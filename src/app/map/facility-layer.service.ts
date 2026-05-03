import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom, forkJoin } from 'rxjs';
import type { Map as MapboxMap, MapMouseEvent } from 'mapbox-gl';
import type { FeatureCollection, Feature, Point } from 'geojson';
import circle from '@turf/circle';
import { ALL_STATE_KEYS, STATE_REGISTRY } from '../state-registry';

export interface FacilityProperties {
  name: string;
  address: string;
  city: string;
  zip: string;
  capacity: number;
  source?: 'dph' | 'npi';
  npi?: string;
  phone?: string;
  pop65plus_5mi: number;
  pop65plus_10mi: number;
  pop65plus_15mi: number;
}

export type RadiusMiles = 5 | 10 | 15;

const SOURCE_ID = 'all-facilities';
const POINTS_LAYER_ID = 'facility-points';
const RADIUS_SOURCE_ID = 'facility-radius';
const RADIUS_LAYER_ID = 'facility-radius-fill';
const RADIUS_LINE_LAYER_ID = 'facility-radius-line';

function buildRadiusGeoJson(
  facilities: FeatureCollection<Point, FacilityProperties>,
  radiusMiles: RadiusMiles,
): FeatureCollection {
  const features = facilities.features.map((f) => {
    const c = circle(f.geometry.coordinates as [number, number], radiusMiles, {
      units: 'miles',
      steps: 64,
    });
    c.properties = { ...f.properties };
    return c;
  });
  return { type: 'FeatureCollection', features };
}

@Injectable({ providedIn: 'root' })
export class FacilityLayerService {
  private loaded = false;
  private map: MapboxMap | null = null;
  private facilityData: FeatureCollection<Point, FacilityProperties> | null = null;

  readonly selectedFacility = signal<FacilityProperties | null>(null);
  readonly radiusMiles = signal<RadiusMiles | null>(null);

  constructor(private http: HttpClient) {}

  async addToMap(map: MapboxMap): Promise<void> {
    if (this.loaded) return;

    this.map = map;

    const requests = ALL_STATE_KEYS.map((key) =>
      this.http.get<FeatureCollection<Point, FacilityProperties>>(
        `/assets/data/${STATE_REGISTRY[key].facilityFile}`,
      ),
    );
    const collections = await firstValueFrom(forkJoin(requests));
    const geojson: FeatureCollection<Point, FacilityProperties> = {
      type: 'FeatureCollection',
      features: collections.flatMap((c) => c.features),
    };

    this.facilityData = geojson;

    map.addSource(SOURCE_ID, { type: 'geojson', data: geojson });

    map.addLayer({
      id: POINTS_LAYER_ID,
      type: 'circle',
      source: SOURCE_ID,
      paint: {
        'circle-radius': 4,
        // 'circle-color': '#e63946',
        'circle-color': '#0a0a0a',
        'circle-stroke-width': 1,
        'circle-stroke-color': '#ffffff',
        'circle-radius-transition': { duration: 250 },
        'circle-color-transition': { duration: 200 },
      },
    });

    map.addSource(RADIUS_SOURCE_ID, {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
    });

    map.addLayer(
      {
        id: RADIUS_LAYER_ID,
        type: 'fill',
        source: RADIUS_SOURCE_ID,
        paint: {
          // 'fill-color': '#e63946', //red with opacity for radius fill
          'fill-color': '#0a0a0a', //red with opacity for radius fill
          'fill-opacity': 0.08,
        },
      },
      POINTS_LAYER_ID,
    );

    map.addLayer(
      {
        id: RADIUS_LINE_LAYER_ID,
        type: 'line',
        source: RADIUS_SOURCE_ID,
        paint: {
          // 'line-color': '#e63946',
          'line-color': '#0a0a0a',
          'line-width': 1.5,
          'line-opacity': 0.5,
          'line-dasharray': [3, 2],
        },
      },
      POINTS_LAYER_ID,
    );

    this.setupInteraction(map);
    this.loaded = true;
  }

  private setupInteraction(map: MapboxMap): void {
    map.on('mouseenter', POINTS_LAYER_ID, () => {
      map.getCanvas().style.cursor = 'pointer';
    });

    map.on('mouseleave', POINTS_LAYER_ID, () => {
      map.getCanvas().style.cursor = '';
    });

    map.on('click', POINTS_LAYER_ID, (e: MapMouseEvent) => {
      const feature = map.queryRenderedFeatures(e.point, { layers: [POINTS_LAYER_ID] })[0];
      if (feature?.properties) {
        const props = feature.properties as unknown as FacilityProperties;
        this.selectedFacility.set(props);
        this.applySelectionStyle(props.name);
      }
    });
  }

  private applySelectionStyle(selectedName: string | null): void {
    if (!this.map || !this.loaded) return;
    const match = ['==', ['get', 'name'], selectedName ?? '__none__'];

    this.map.setPaintProperty(POINTS_LAYER_ID, 'circle-radius', [
      'case',
      match,
      8,
      4,
    ]);
    this.map.setPaintProperty(POINTS_LAYER_ID, 'circle-color', [
      'case',
      match,
      // '#ffd60a', //yellow for selected/highlighted facility
      // '#fa00df', //pink for selected/highlighted facility
      '#00f2ff', //cyan for selected/highlighted facility
      // '#e63946', //once one selection is made, this is refleted everywhere
      '#0a0a0a', //once one selection is made, this is refleted everywhere
    ]);
    this.map.setPaintProperty(POINTS_LAYER_ID, 'circle-stroke-color', [
      'case',
      match,
      '#1a1a1a',
      '#ffffff',
    ]);
  }

  clearSelection(): void {
    this.selectedFacility.set(null);
    this.applySelectionStyle(null);
  }

  updateRadius(radiusMiles: RadiusMiles | null): void {
    if (!this.map || !this.loaded || !this.facilityData) return;

    this.radiusMiles.set(radiusMiles);

    const source = this.map.getSource(RADIUS_SOURCE_ID) as mapboxgl.GeoJSONSource | undefined;
    if (!source) return;

    if (!radiusMiles) {
      source.setData({ type: 'FeatureCollection', features: [] });
      return;
    }

    source.setData(buildRadiusGeoJson(this.facilityData, radiusMiles));
  }

  isLoaded(): boolean {
    return this.loaded;
  }

  resetLoaded(): void {
    this.loaded = false;
  }
}

export {
  SOURCE_ID as FACILITY_SOURCE_ID,
  POINTS_LAYER_ID as FACILITY_POINTS_LAYER_ID,
  RADIUS_SOURCE_ID as FACILITY_RADIUS_SOURCE_ID,
  RADIUS_LAYER_ID as FACILITY_RADIUS_LAYER_ID,
  RADIUS_LINE_LAYER_ID as FACILITY_RADIUS_LINE_LAYER_ID,
  buildRadiusGeoJson,
};
