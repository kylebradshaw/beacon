import { Injectable, computed, signal } from '@angular/core';
import {
  type AgeBracket,
  type LanguageKey,
  type IncomeBracket,
  INCOME_OPTIONS,
} from './filter.types';
import type { RadiusMiles } from '../map/facility-layer.service';

@Injectable({ providedIn: 'root' })
export class FilterService {
  readonly ageBracket = signal<AgeBracket>('age_pop65plus');
  readonly language = signal<LanguageKey | null>(null);
  readonly incomeBracket = signal<IncomeBracket | null>(null);
  readonly facilityRadius = signal<RadiusMiles | null>(null);

  readonly activeColorProperty = computed<string>(() => {
    return this.language() ?? this.ageBracket();
  });

  readonly incomeRange = computed<[number, number] | null>(() => {
    const bracket = this.incomeBracket();
    if (!bracket) return null;
    const opt = INCOME_OPTIONS.find((o) => o.value === bracket);
    return opt ? [opt.min, opt.max] : null;
  });
}
