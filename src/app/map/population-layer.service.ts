import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import type { Map as MapboxMap } from 'mapbox-gl';
import type { FeatureCollection } from 'geojson';

const SOURCE_ID = 'ma-tracts';
const FILL_LAYER_ID = 'tract-fill';
const LINE_LAYER_ID = 'tract-line';

const COLOR_RAMP: [number, string][] = [
  [0, '#0d1b2a'],
  [100, '#1b3a4b'],
  [300, '#3a7ca5'],
  [600, '#81c3d7'],
  [1000, '#f0c808'],
  [2000, '#e6550d'],
  [4000, '#a63603'],
];

function buildFillColor(property: string): mapboxgl.Expression {
  const stops: (number | string)[] = [];
  for (const [value, color] of COLOR_RAMP) {
    stops.push(value, color);
  }
  return ['interpolate', ['linear'], ['get', property], ...stops] as mapboxgl.Expression;
}

function buildIncomeOpacity(min: number, max: number): mapboxgl.Expression {
  return [
    'case',
    ['all', ['>=', ['get', 'income_median'], min], ['<=', ['get', 'income_median'], max]],
    0.7,
    0.05,
  ] as mapboxgl.Expression;
}

@Injectable({ providedIn: 'root' })
export class PopulationLayerService {
  private loaded = false;
  private map: MapboxMap | null = null;

  constructor(private http: HttpClient) {}

  async addToMap(map: MapboxMap): Promise<void> {
    if (this.loaded) return;

    this.map = map;

    const geojson = await firstValueFrom(
      this.http.get<FeatureCollection>('/assets/data/ma-tracts.geojson'),
    );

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

    this.loaded = true;
  }

  updateChoropleth(property: string, incomeRange: [number, number] | null): void {
    if (!this.map || !this.loaded) return;

    this.map.setPaintProperty(FILL_LAYER_ID, 'fill-color', buildFillColor(property));

    if (incomeRange) {
      this.map.setPaintProperty(
        FILL_LAYER_ID,
        'fill-opacity',
        buildIncomeOpacity(incomeRange[0], incomeRange[1]),
      );
    } else {
      this.map.setPaintProperty(FILL_LAYER_ID, 'fill-opacity', 0.7);
    }
  }

  isLoaded(): boolean {
    return this.loaded;
  }
}

export { SOURCE_ID, FILL_LAYER_ID, LINE_LAYER_ID, COLOR_RAMP, buildFillColor, buildIncomeOpacity };
