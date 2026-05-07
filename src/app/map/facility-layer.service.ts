import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom, forkJoin } from 'rxjs';
import type { Map as MapboxMap, MapMouseEvent } from 'mapbox-gl';
import type { FeatureCollection, Feature, Point } from 'geojson';
import circle from '@turf/circle';
import { LOADED_STATE_KEYS, STATE_REGISTRY } from '../state-registry';

export type ServiceType = 'adult-daycare' | 'home-health';

export interface FacilityProperties {
  name: string;
  address: string;
  city: string;
  zip: string;
  capacity: number;
  source?: 'dph' | 'npi' | 'cms';
  serviceType?: ServiceType;
  npi?: string;
  phone?: string;
  pop65plus_5mi: number;
  pop65plus_10mi: number;
  pop65plus_15mi: number;
}

export type RadiusMiles = 5 | 10 | 15;

const SOURCE_ID = 'all-facilities';
const ADC_LAYER_ID = 'facility-points-adc';
const HH_LAYER_ID = 'facility-points-hh';
const RADIUS_SOURCE_ID = 'facility-radius';
const RADIUS_LAYER_ID = 'facility-radius-fill';
const RADIUS_LINE_LAYER_ID = 'facility-radius-line';

/** @deprecated Use ADC_LAYER_ID or HH_LAYER_ID */
const POINTS_LAYER_ID = ADC_LAYER_ID;

function buildRadiusGeoJson(
  facilities: FeatureCollection<Point, FacilityProperties>,
  radiusMiles: RadiusMiles,
): FeatureCollection {
  const adcFeatures = facilities.features.filter(
    (f) => !f.properties.serviceType || f.properties.serviceType === 'adult-daycare',
  );
  const features = adcFeatures.map((f) => {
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
  readonly adcVisible = signal(true);
  readonly hhVisible = signal(true);

  constructor(private http: HttpClient) {}

  async addToMap(map: MapboxMap): Promise<void> {
    if (this.loaded) return;

    this.map = map;

    const collections = LOADED_STATE_KEYS.length
      ? await firstValueFrom(
          forkJoin(
            LOADED_STATE_KEYS.map((key) =>
              this.http.get<FeatureCollection<Point, FacilityProperties>>(
                `/assets/data/${STATE_REGISTRY[key].facilityFile}`,
              ),
            ),
          ),
        )
      : [];
    const geojson: FeatureCollection<Point, FacilityProperties> = {
      type: 'FeatureCollection',
      features: collections.flatMap((c) => c.features),
    };

    this.facilityData = geojson;

    map.addSource(SOURCE_ID, { type: 'geojson', data: geojson });

    // Adult daycare layer — solid dark circles
    map.addLayer({
      id: ADC_LAYER_ID,
      type: 'circle',
      source: SOURCE_ID,
      filter: ['any',
        ['!', ['has', 'serviceType']],
        ['==', ['get', 'serviceType'], 'adult-daycare'],
      ],
      paint: {
        'circle-radius': 4,
        'circle-color': '#0a0a0a',
        'circle-stroke-width': 1,
        'circle-stroke-color': '#ffffff',
        'circle-radius-transition': { duration: 250 },
        'circle-color-transition': { duration: 200 },
      },
    });

    // Home health layer — distinct cross/plus style (smaller, colored)
    map.addLayer({
      id: HH_LAYER_ID,
      type: 'circle',
      source: SOURCE_ID,
      filter: ['==', ['get', 'serviceType'], 'home-health'],
      paint: {
        'circle-radius': 3,
        'circle-color': '#e63946',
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
          'fill-color': '#0a0a0a',
          'fill-opacity': 0.08,
        },
      },
      ADC_LAYER_ID,
    );

    map.addLayer(
      {
        id: RADIUS_LINE_LAYER_ID,
        type: 'line',
        source: RADIUS_SOURCE_ID,
        paint: {
          'line-color': '#0a0a0a',
          'line-width': 1.5,
          'line-opacity': 0.5,
          'line-dasharray': [3, 2],
        },
      },
      ADC_LAYER_ID,
    );

    this.setupInteraction(map);
    this.loaded = true;
  }

  private setupInteraction(map: MapboxMap): void {
    for (const layerId of [ADC_LAYER_ID, HH_LAYER_ID]) {
      map.on('mouseenter', layerId, () => {
        map.getCanvas().style.cursor = 'pointer';
      });

      map.on('mouseleave', layerId, () => {
        map.getCanvas().style.cursor = '';
      });

      map.on('click', layerId, (e: MapMouseEvent) => {
        const feature = map.queryRenderedFeatures(e.point, { layers: [layerId] })[0];
        if (feature?.properties) {
          const props = feature.properties as unknown as FacilityProperties;
          this.selectedFacility.set(props);
          this.applySelectionStyle(props.name);
        }
      });
    }
  }

  private applySelectionStyle(selectedName: string | null): void {
    if (!this.map || !this.loaded) return;
    const match = ['==', ['get', 'name'], selectedName ?? '__none__'];

    for (const layerId of [ADC_LAYER_ID, HH_LAYER_ID]) {
      const defaultRadius = layerId === HH_LAYER_ID ? 3 : 4;
      const defaultColor = layerId === HH_LAYER_ID ? '#e63946' : '#0a0a0a';

      this.map.setPaintProperty(layerId, 'circle-radius', [
        'case',
        match,
        8,
        defaultRadius,
      ]);
      this.map.setPaintProperty(layerId, 'circle-color', [
        'case',
        match,
        '#00f2ff',
        defaultColor,
      ]);
      this.map.setPaintProperty(layerId, 'circle-stroke-color', [
        'case',
        match,
        '#1a1a1a',
        '#ffffff',
      ]);
    }
  }

  clearSelection(): void {
    this.selectedFacility.set(null);
    this.applySelectionStyle(null);
  }

  toggleAdcVisibility(): void {
    if (!this.map || !this.loaded) return;
    const visible = !this.adcVisible();
    this.adcVisible.set(visible);
    this.map.setLayoutProperty(ADC_LAYER_ID, 'visibility', visible ? 'visible' : 'none');
  }

  toggleHhVisibility(): void {
    if (!this.map || !this.loaded) return;
    const visible = !this.hhVisible();
    this.hhVisible.set(visible);
    this.map.setLayoutProperty(HH_LAYER_ID, 'visibility', visible ? 'visible' : 'none');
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
  ADC_LAYER_ID as FACILITY_ADC_LAYER_ID,
  HH_LAYER_ID as FACILITY_HH_LAYER_ID,
  ADC_LAYER_ID as FACILITY_POINTS_LAYER_ID,
  RADIUS_SOURCE_ID as FACILITY_RADIUS_SOURCE_ID,
  RADIUS_LAYER_ID as FACILITY_RADIUS_LAYER_ID,
  RADIUS_LINE_LAYER_ID as FACILITY_RADIUS_LINE_LAYER_ID,
  buildRadiusGeoJson,
};
