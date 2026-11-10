import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import type { Map as MapboxMap, MapMouseEvent } from 'mapbox-gl';
import type { Feature, FeatureCollection, Polygon, MultiPolygon } from 'geojson';
import centroid from '@turf/centroid';
import type { TractProperties } from './tract-detail';
import { LOADED_STATE_KEYS, STATE_REGISTRY, isStateLoaded, type StateKey } from '../state-registry';
import type { LayerMode } from '../filters/filter.types';

const SOURCE_ID = 'all-tracts';
const FILL_LAYER_ID = 'tract-fill';
const LINE_LAYER_ID = 'tract-line';
const HIGHLIGHT_LAYER_ID = 'tract-highlight';

const COLOR_RAMP: [number, string][] = [
  [0, '#0d1b2a'],
  [100, '#1b3a4b'],
  [300, '#3a7ca5'],
  [600, '#81c3d7'],
  [1000, '#f0c808'],
  [2000, '#e6550d'],
  [4000, '#a63603'],
];

// Purple → magenta: who could use homecare
const ELIGIBLE_COLOR_RAMP: [number, string][] = [
  [0, '#1a0a2e'],
  [50, '#3b1261'],
  [120, '#6a1b9a'],
  [200, '#9c27b0'],
  [300, '#ce5fdb'],
  [500, '#f48fb1'],
  [1000, '#fce4ec'],
];

// Green → teal: who is receiving services
const RECEIVING_COLOR_RAMP: [number, string][] = [
  [0, '#0a1f0e'],
  [15, '#1b5e20'],
  [40, '#2e7d32'],
  [75, '#43a047'],
  [120, '#66bb6a'],
  [200, '#a5d6a7'],
  [400, '#e8f5e9'],
];

// Orange → red: unmet need / alert
const GAP_COLOR_RAMP: [number, string][] = [
  [0, '#1a0c00'],
  [30, '#7f2704'],
  [80, '#d84315'],
  [150, '#ff6d00'],
  [250, '#ffa726'],
  [400, '#ffcc80'],
  [800, '#fff3e0'],
];

const HOMECARE_RAMPS: Record<string, [number, string][]> = {
  homecareEligible: ELIGIBLE_COLOR_RAMP,
  homecareReceiving: RECEIVING_COLOR_RAMP,
  homecareGap: GAP_COLOR_RAMP,
};

const MISSING_FILL_COLOR = '#1a1a2e';
const MISSING_FILL_OPACITY = 0.15;

function buildRampExpression(valueExpr: string | unknown[], ramp: [number, string][]): unknown[] {
  const stops: (number | string)[] = [];
  for (const [value, color] of ramp) {
    stops.push(value, color);
  }
  const input = typeof valueExpr === 'string' ? ['get', valueExpr] : valueExpr;
  return ['interpolate', ['linear'], input, ...stops];
}

function buildFillColor(valueExpr: string | unknown[]): mapboxgl.Expression {
  return buildRampExpression(valueExpr, COLOR_RAMP) as unknown as mapboxgl.Expression;
}

function buildHomecareFillColor(property: string): mapboxgl.Expression {
  const ramp = HOMECARE_RAMPS[property] ?? ELIGIBLE_COLOR_RAMP;
  return [
    'case',
    ['==', ['get', property], null],
    MISSING_FILL_COLOR,
    buildRampExpression(property, ramp),
  ] as unknown as mapboxgl.Expression;
}

function buildHomecareOpacity(property: string, baseOpacity: number): mapboxgl.Expression {
  return [
    'case',
    ['==', ['get', property], null],
    MISSING_FILL_OPACITY,
    baseOpacity,
  ] as unknown as mapboxgl.Expression;
}

/**
 * Compute centroid {lat, lng} for a tract feature. Returns null when
 * geometry is missing (e.g., test mocks that only carry properties).
 */
function featureCentroid(feature: Feature): { lat: number; lng: number } | null {
  const geom = feature.geometry as Polygon | MultiPolygon | undefined;
  if (!geom || (geom.type !== 'Polygon' && geom.type !== 'MultiPolygon')) {
    return null;
  }
  const c = centroid({ type: 'Feature', properties: {}, geometry: geom });
  const [lng, lat] = c.geometry.coordinates as [number, number];
  return { lat, lng };
}

function buildIncomeOpacity(min: number, max: number, baseOpacity = 0.7): mapboxgl.Expression {
  return [
    'case',
    ['all', ['>=', ['get', 'income_median'], min], ['<=', ['get', 'income_median'], max]],
    baseOpacity,
    0.05,
  ] as mapboxgl.Expression;
}

@Injectable({ providedIn: 'root' })
export class PopulationLayerService {
  private loaded = false;
  private map: MapboxMap | null = null;
  private hoveredId: string | null = null;

  /** Per-state tract feature cache. Survives style swaps and addToMap resets. */
  private readonly loadedStateData = new Map<StateKey, FeatureCollection>();
  /** Per-state in-flight or completed load promises — keyed for idempotency. */
  private readonly loadStatePromises = new Map<StateKey, Promise<void>>();

  readonly selectedTract = signal<TractProperties | null>(null);
  readonly selectedTractCentroid = signal<{ lat: number; lng: number } | null>(null);

  constructor(private http: HttpClient) {}

  clearSelection(): void {
    this.selectedTract.set(null);
    this.selectedTractCentroid.set(null);
  }

  async addToMap(map: MapboxMap, seedKeys: readonly StateKey[] = LOADED_STATE_KEYS): Promise<void> {
    if (this.loaded) return;

    this.map = map;

    // Bootstrap the requested seed states. Default is LOADED_STATE_KEYS for
    // back-compat; MapComponent passes [activeState] (or []) so first paint
    // fetches only the user's current state. Each loadStateInternal call is
    // idempotent, so the active-state effect wiring will reuse this cache.
    await Promise.all(seedKeys.map((key) => this.loadStateInternal(key)));

    map.addSource(SOURCE_ID, { type: 'geojson', data: this.combinedCollection() });

    // Insert tract layers below the basemap water layer so that ocean/water
    // naturally masks coastal tract polygons that extend into territorial waters.
    const waterLayerId = map.getStyle().layers?.find(
      (l) => l.id.startsWith('water') && l.type === 'fill',
    )?.id;

    map.addLayer({
      id: FILL_LAYER_ID,
      type: 'fill',
      source: SOURCE_ID,
      paint: {
        'fill-color': buildFillColor('age_pop65plus') as unknown as string,
        'fill-opacity': 0.7,
      },
    }, waterLayerId);

    map.addLayer({
      id: LINE_LAYER_ID,
      type: 'line',
      source: SOURCE_ID,
      paint: {
        'line-color': '#ffffff',
        'line-width': 0.3,
        'line-opacity': 0.4,
      },
    }, waterLayerId);

    map.addLayer({
      id: HIGHLIGHT_LAYER_ID,
      type: 'line',
      source: SOURCE_ID,
      paint: {
        'line-color': '#ffffff',
        'line-width': 2,
        'line-opacity': 0.9,
      },
      filter: ['==', ['get', 'geoid'], ''],
    }, waterLayerId);

    this.setupInteraction(map);
    this.loaded = true;
  }

  private setupInteraction(map: MapboxMap): void {
    map.on('mousemove', FILL_LAYER_ID, (e: MapMouseEvent) => {
      const feature = map.queryRenderedFeatures(e.point, { layers: [FILL_LAYER_ID] })[0];
      if (!feature) return;

      const geoid = feature.properties?.['geoid'] as string | undefined;
      if (geoid && geoid !== this.hoveredId) {
        this.hoveredId = geoid;
        map.setFilter(HIGHLIGHT_LAYER_ID, ['==', ['get', 'geoid'], geoid]);
        map.getCanvas().style.cursor = 'pointer';
      }
    });

    map.on('mouseleave', FILL_LAYER_ID, () => {
      this.hoveredId = null;
      map.setFilter(HIGHLIGHT_LAYER_ID, ['==', ['get', 'geoid'], '']);
      map.getCanvas().style.cursor = '';
    });

    map.on('click', FILL_LAYER_ID, (e: MapMouseEvent) => {
      const feature = map.queryRenderedFeatures(e.point, { layers: [FILL_LAYER_ID] })[0];
      if (feature?.properties) {
        this.selectedTract.set(feature.properties as unknown as TractProperties);
        this.selectedTractCentroid.set(featureCentroid(feature as Feature));
      }
    });

    map.on('click', (e: MapMouseEvent) => {
      const features = map.queryRenderedFeatures(e.point, { layers: [FILL_LAYER_ID] });
      if (features.length === 0) {
        this.clearSelection();
      }
    });
  }

  updateChoropleth(valueExpr: string | unknown[], incomeRange: [number, number] | null, baseOpacity = 0.7, layerMode: LayerMode = 'population'): void {
    if (!this.map || !this.loaded) return;

    if (layerMode !== 'population' && typeof valueExpr === 'string') {
      this.map.setPaintProperty(FILL_LAYER_ID, 'fill-color', buildHomecareFillColor(valueExpr));
      this.map.setPaintProperty(FILL_LAYER_ID, 'fill-opacity', buildHomecareOpacity(valueExpr, baseOpacity));
    } else {
      this.map.setPaintProperty(FILL_LAYER_ID, 'fill-color', buildFillColor(valueExpr));
      if (incomeRange) {
        this.map.setPaintProperty(
          FILL_LAYER_ID,
          'fill-opacity',
          buildIncomeOpacity(incomeRange[0], incomeRange[1], baseOpacity),
        );
      } else {
        this.map.setPaintProperty(FILL_LAYER_ID, 'fill-opacity', baseOpacity);
      }
    }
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
   * via setData so the new tracts render without a full layer rebuild.
   */
  loadState(key: StateKey): Promise<void> {
    return this.loadStateInternal(key).then(() => this.refreshSource());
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
      this.http.get<FeatureCollection>(`/assets/data/${entry.tractFile}`),
    ).then((collection) => {
      this.loadedStateData.set(key, collection);
    });
    this.loadStatePromises.set(key, promise);
    return promise;
  }

  private combinedCollection(): FeatureCollection {
    return {
      type: 'FeatureCollection',
      features: Array.from(this.loadedStateData.values()).flatMap((c) => c.features),
    };
  }

  private refreshSource(): void {
    if (!this.map || !this.loaded) return;
    const source = this.map.getSource(SOURCE_ID) as mapboxgl.GeoJSONSource | undefined;
    if (!source) return;
    source.setData(this.combinedCollection());
  }
}

export { SOURCE_ID, FILL_LAYER_ID, LINE_LAYER_ID, HIGHLIGHT_LAYER_ID, COLOR_RAMP, ELIGIBLE_COLOR_RAMP, RECEIVING_COLOR_RAMP, GAP_COLOR_RAMP, HOMECARE_RAMPS, MISSING_FILL_COLOR, MISSING_FILL_OPACITY, buildFillColor, buildHomecareFillColor, buildHomecareOpacity, buildIncomeOpacity };
