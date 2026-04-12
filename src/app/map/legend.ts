import { Component, computed, inject } from '@angular/core';
import { FilterService } from '../filters/filter.service';
import {
  AGE_OPTIONS,
  RACE_OPTIONS,
  LANGUAGE_OPTIONS,
} from '../filters/filter.types';
import { COLOR_RAMP } from './population-layer.service';
import { HlmOverlayCard } from '../ui/overlay-card';

function formatStop(n: number): string {
  if (n >= 1000) return `${n / 1000}k`;
  return String(n);
}

function buildGradientCss(): string {
  const min = COLOR_RAMP[0][0];
  const max = COLOR_RAMP[COLOR_RAMP.length - 1][0];
  const span = max - min;
  const stops = COLOR_RAMP.map(([value, color]) => {
    const pct = ((value - min) / span) * 100;
    return `${color} ${pct}%`;
  });
  return `linear-gradient(to right, ${stops.join(', ')})`;
}

const AGE_LABEL = new Map(AGE_OPTIONS.map((o) => [o.value, o.label]));
const RACE_LABEL = new Map(RACE_OPTIONS.map((o) => [o.value, o.label]));
const LANGUAGE_LABEL = new Map(LANGUAGE_OPTIONS.map((o) => [o.value, o.label]));

@Component({
  selector: 'app-legend',
  standalone: true,
  imports: [HlmOverlayCard],
  template: `
    <div class="legend" hlmOverlayCard>
      <div class="title">{{ title() }}</div>
      <div class="subtitle">People per tract</div>
      <div class="bar" [style.background]="gradient"></div>
      <div class="ticks">
        @for (stop of stops; track stop.value) {
          <span class="tick">{{ stop.label }}</span>
        }
      </div>
    </div>
  `,
  styleUrl: './legend.scss',
})
export class LegendComponent {
  private filters = inject(FilterService);

  readonly gradient = buildGradientCss();
  readonly stops = COLOR_RAMP.map(([value]) => ({
    value,
    label: formatStop(value),
  }));

  readonly title = computed<string>(() => {
    const races = Array.from(this.filters.races());
    if (races.length > 1) {
      return `${races.length} race groups (combined)`;
    }
    if (races.length === 1) {
      return RACE_LABEL.get(races[0]) ?? races[0];
    }
    const lang = this.filters.language();
    if (lang) {
      const label = LANGUAGE_LABEL.get(lang) ?? lang;
      return `${label} speakers`;
    }
    const age = this.filters.ageBracket();
    return `Population ${AGE_LABEL.get(age) ?? age}`;
  });
}
