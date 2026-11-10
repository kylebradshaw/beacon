import { Injectable, computed, inject, signal } from '@angular/core';
import { BEACON_CONFIG_TOKEN } from '../beacon-config.token';
import {
  type AgeBracket,
  type LanguageKey,
  type RaceKey,
  type IncomeBracket,
  type LayerMode,
  INCOME_OPTIONS,
  LAYER_MODE_OPTIONS,
} from './filter.types';
import type { RadiusMiles } from '../map/facility-layer.service';

export type ColorValueExpression = string | unknown[];

@Injectable({ providedIn: 'root' })
export class FilterService {
  readonly layerMode = signal<LayerMode>('population');
  readonly ageBracket = signal<AgeBracket>('age_pop65plus');
  readonly language = signal<LanguageKey | null>(null);
  readonly races = signal<ReadonlySet<RaceKey>>(new Set());
  readonly incomeBracket = signal<IncomeBracket | null>(null);
  readonly facilityRadius = signal<RadiusMiles | null>(null);
  readonly populationOpacity = signal<number>(0.7);

  readonly ethnicityEnabled = inject(BEACON_CONFIG_TOKEN).dataPoints.ethnicity;

  readonly activeRaces = computed<RaceKey[]>(() =>
    this.ethnicityEnabled ? Array.from(this.races()) : [],
  );

  readonly activeColorProperty = computed<ColorValueExpression>(() => {
    const mode = this.layerMode();
    if (mode !== 'population') {
      const opt = LAYER_MODE_OPTIONS.find((o) => o.value === mode);
      return opt?.property ?? 'homecareGap';
    }
    const selectedRaces = this.activeRaces();
    if (selectedRaces.length === 1) {
      return selectedRaces[0];
    }
    if (selectedRaces.length > 1) {
      return ['+', ...selectedRaces.map((key) => ['get', key])];
    }
    return this.language() ?? this.ageBracket();
  });

  readonly incomeRange = computed<[number, number] | null>(() => {
    const bracket = this.incomeBracket();
    if (!bracket) return null;
    const opt = INCOME_OPTIONS.find((o) => o.value === bracket);
    return opt ? [opt.min, opt.max] : null;
  });

  toggleRace(key: RaceKey): void {
    const next = new Set(this.races());
    if (next.has(key)) {
      next.delete(key);
    } else {
      next.add(key);
    }
    this.races.set(next);
  }
}
