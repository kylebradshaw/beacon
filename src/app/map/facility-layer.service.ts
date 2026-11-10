import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import type { Map as MapboxMap, MapMouseEvent } from 'mapbox-gl';
import type { FeatureCollection, Feature, Point } from 'geojson';
import circle from '@turf/circle';
import { LOADED_STATE_KEYS, STATE_REGISTRY, isStateLoaded, type StateKey } from '../state-registry';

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
  /** USPS code of the per-state file the feature was loaded from (stamped at load). */
  state?: string;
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

  /** Per-state facility cache. Survives style swaps and addToMap resets. */
  private readonly loadedStateData = new Map<
    StateKey,
    FeatureCollection<Point, FacilityProperties>
  >();
  /** Per-state in-flight or completed load promises — keyed for idempotency. */
  private readonly loadStatePromises = new Map<StateKey, Promise<void>>();

  readonly selectedFacility = signal<FacilityProperties | null>(null);
  readonly radiusMiles = signal<RadiusMiles | null>(null);
  readonly adcVisible = signal(true);
  readonly hhVisible = signal(true);

  constructor(private http: HttpClient) {}

  async addToMap(map: MapboxMap, seedKeys: readonly StateKey[] = LOADED_STATE_KEYS): Promise<void> {
    if (this.loaded) return;

    this.map = map;

    // Bootstrap the requested seed states. Default is LOADED_STATE_KEYS for
    // back-compat; MapComponent passes [activeState] (or []) so first paint
    // fetches only the user's current state. Each loadStateInternal call is
    // idempotent, so the active-state effect wiring will reuse this cache.
    await Promise.all(seedKeys.map((key) => this.loadStateInternal(key)));

    const geojson = this.combinedCollection();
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

  /**
   * Per-state lazy load. Idempotent: repeat calls for the same key return
   * the same promise. States without published artifacts are a no-op so
   * the picker/detector wiring can call this freely without 404ing on
   * non-LOADED states. After the fetch resolves, the source is refreshed
   * via setData and any active radius rendering is rebuilt.
   */
  loadState(key: StateKey): Promise<void> {
    return this.loadStateInternal(key).then(() => {
      this.refreshSource();
      this.refreshRadius();
    });
  }

  private loadStateInternal(key: StateKey): Promise<void> {
    const existing = this.loadStatePromises.get(key);
    if (existing) return existing;

    const entry = STATE_REGISTRY[key];
    if (!isStateLoaded(key)) {
      const noop = Promise.resolve();
      this.loadStatePromises.set(key, noop);
      return noop;
    }

    const promise = firstValueFrom(
      this.http.get<FeatureCollection<Point, FacilityProperties>>(
        `/assets/data/${entry.facilityFile}`,
      ),
    ).then((collection) => {
      const state = key.toUpperCase();
      this.loadedStateData.set(key, {
        ...collection,
        features: collection.features.map((f) => ({ ...f, properties: { ...f.properties, state } })),
      });
    });
    this.loadStatePromises.set(key, promise);
    return promise;
  }

  private combinedCollection(): FeatureCollection<Point, FacilityProperties> {
    return {
      type: 'FeatureCollection',
      features: Array.from(this.loadedStateData.values()).flatMap((c) => c.features),
    };
  }

  private refreshSource(): void {
    if (!this.map || !this.loaded) return;
    const combined = this.combinedCollection();
    this.facilityData = combined;
    const source = this.map.getSource(SOURCE_ID) as mapboxgl.GeoJSONSource | undefined;
    if (!source) return;
    source.setData(combined);
  }

  private refreshRadius(): void {
    const radius = this.radiusMiles();
    if (radius != null) this.updateRadius(radius);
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
