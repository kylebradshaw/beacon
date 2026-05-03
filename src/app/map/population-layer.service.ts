import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom, forkJoin } from 'rxjs';
import type { Map as MapboxMap, MapMouseEvent } from 'mapbox-gl';
import type { FeatureCollection } from 'geojson';
import type { TractProperties } from './tract-detail';
import { ALL_STATE_KEYS, STATE_REGISTRY } from '../state-registry';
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

const HOMECARE_COLOR_RAMP: [number, string][] = [
  [0, '#0d1b2a'],
  [10, '#1b3a4b'],
  [50, '#3a7ca5'],
  [100, '#81c3d7'],
  [200, '#f0c808'],
  [400, '#e6550d'],
  [800, '#a63603'],
];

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
  return [
    'case',
    ['==', ['get', property], null],
    MISSING_FILL_COLOR,
    ...buildRampExpression(property, HOMECARE_COLOR_RAMP).slice(0) as unknown[],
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

  readonly selectedTract = signal<TractProperties | null>(null);

  constructor(private http: HttpClient) {}

  async addToMap(map: MapboxMap): Promise<void> {
    if (this.loaded) return;

    this.map = map;

    const requests = ALL_STATE_KEYS.map((key) =>
      this.http.get<FeatureCollection>(`/assets/data/${STATE_REGISTRY[key].tractFile}`),
    );
    const collections = await firstValueFrom(forkJoin(requests));
    const geojson: FeatureCollection = {
      type: 'FeatureCollection',
      features: collections.flatMap((c) => c.features),
    };

    map.addSource(SOURCE_ID, { type: 'geojson', data: geojson });

    map.addLayer({
      id: FILL_LAYER_ID,
      type: 'fill',
      source: SOURCE_ID,
      paint: {
        'fill-color': buildFillColor('age_pop65plus') as unknown as string,
        'fill-opacity': 0.7,
      },
    });

    map.addLayer({
      id: LINE_LAYER_ID,
      type: 'line',
      source: SOURCE_ID,
      paint: {
        'line-color': '#ffffff',
        'line-width': 0.3,
        'line-opacity': 0.4,
      },
    });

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
    });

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
      }
    });

    map.on('click', (e: MapMouseEvent) => {
      const features = map.queryRenderedFeatures(e.point, { layers: [FILL_LAYER_ID] });
      if (features.length === 0) {
        this.selectedTract.set(null);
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
}

export { SOURCE_ID, FILL_LAYER_ID, LINE_LAYER_ID, HIGHLIGHT_LAYER_ID, COLOR_RAMP, HOMECARE_COLOR_RAMP, MISSING_FILL_COLOR, MISSING_FILL_OPACITY, buildFillColor, buildHomecareFillColor, buildHomecareOpacity, buildIncomeOpacity };
