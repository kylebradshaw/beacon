import { Component, computed, inject } from '@angular/core';
import { FilterService } from '../filters/filter.service';
import {
  AGE_OPTIONS,
  RACE_OPTIONS,
  LANGUAGE_OPTIONS,
  LAYER_MODE_OPTIONS,
} from '../filters/filter.types';
import { COLOR_RAMP, HOMECARE_RAMPS, ELIGIBLE_COLOR_RAMP } from './population-layer.service';
import { HlmOverlayCard } from '../ui/overlay-card';
import { ActiveStateDetectorService } from './active-state-detector.service';
import { DataQualityService } from './data-quality.service';
import { STATE_REGISTRY, type StateKey } from '../state-registry';
import {
  badgeVariant,
  dataQualityExplanation,
  formatRelativeRefresh,
  tierLabel,
} from './data-quality.helpers';

function formatStop(n: number): string {
  if (n >= 1000) return `${n / 1000}k`;
  return String(n);
}

function buildGradientCss(ramp: [number, string][]): string {
  const min = ramp[0][0];
  const max = ramp[ramp.length - 1][0];
  const span = max - min;
  const stops = ramp.map(([value, color]) => {
    const pct = ((value - min) / span) * 100;
    return `${color} ${pct}%`;
  });
  return `linear-gradient(to right, ${stops.join(', ')})`;
}

const AGE_LABEL = new Map(AGE_OPTIONS.map((o) => [o.value, o.label]));
const RACE_LABEL = new Map(RACE_OPTIONS.map((o) => [o.value, o.label]));
const LANGUAGE_LABEL = new Map(LANGUAGE_OPTIONS.map((o) => [o.value, o.label]));
const LAYER_MODE_LABEL = new Map(LAYER_MODE_OPTIONS.map((o) => [o.value, o.label]));

const HOMECARE_SUBTITLES: Record<string, string> = {
  homecareEligible: 'Estimated eligible per tract',
  homecareReceiving: 'Estimated receiving per tract',
  homecareGap: 'Estimated unmet need per tract',
};

@Component({
  selector: 'app-legend',
  standalone: true,
  imports: [HlmOverlayCard],
  template: `
    <div class="legend" hlmOverlayCard>
      @if (dataQuality(); as dq) {
        <div class="data-quality">
          <div class="dq-row">
            <span class="state-name">{{ stateName() }}</span>
            <span
              class="tier-badge"
              [class]="'tier-badge tier-' + dq.tierVariant"
              [title]="dq.explanation"
            >{{ dq.label }}</span>
          </div>
          <div class="dq-meta">
            <span class="dq-refresh">Updated {{ dq.refresh }}</span>
            @if (dq.warningCount > 0) {
              <span
                class="dq-warnings"
                [title]="dq.warningsJoined"
              >{{ dq.warningCount }} warning{{ dq.warningCount === 1 ? '' : 's' }}</span>
            }
          </div>
          <div class="dq-explanation">{{ dq.explanation }}</div>
        </div>
      }
      <div class="title">{{ title() }}</div>
      <div class="subtitle">{{ subtitle() }}</div>
      <div class="bar" [style.background]="gradient()"></div>
      <div class="ticks">
        @for (stop of stops(); track stop.value) {
          <span class="tick">{{ stop.label }}</span>
        }
      </div>
    </div>
  `,
  styleUrl: './legend.scss',
})
export class LegendComponent {
  private filters = inject(FilterService);
  private activeStateDetector = inject(ActiveStateDetectorService);
  private dataQualityService = inject(DataQualityService);

  private activeRamp = computed(() => {
    const mode = this.filters.layerMode();
    if (mode === 'population') return COLOR_RAMP;
    const property = LAYER_MODE_OPTIONS.find((o) => o.value === mode)?.property ?? '';
    return HOMECARE_RAMPS[property] ?? ELIGIBLE_COLOR_RAMP;
  });

  readonly gradient = computed(() => buildGradientCss(this.activeRamp()));

  readonly stops = computed(() =>
    this.activeRamp().map(([value]) => ({ value, label: formatStop(value) })),
  );

  readonly subtitle = computed<string>(() => {
    const mode = this.filters.layerMode();
    if (mode !== 'population') {
      return HOMECARE_SUBTITLES[LAYER_MODE_OPTIONS.find((o) => o.value === mode)?.property ?? ''] ?? 'Per tract';
    }
    return 'People per tract';
  });

  readonly title = computed<string>(() => {
    const mode = this.filters.layerMode();
    if (mode !== 'population') {
      return LAYER_MODE_LABEL.get(mode) ?? mode;
    }
    const races = this.filters.activeRaces();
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

  readonly stateName = computed<string>(() => {
    const key = this.activeStateDetector.activeState();
    if (!key) return '';
    return STATE_REGISTRY[key as StateKey]?.name ?? '';
  });

  /**
   * Composed view-model for the data-quality row. Returns null when there
   * is no active state or no manifest has been fetched yet — the template
   * suppresses the row entirely in that case rather than rendering a stub.
   */
  readonly dataQuality = computed(() => {
    const key = this.activeStateDetector.activeState();
    const dq = this.dataQualityService.get(key);
    if (!dq) return null;
    return {
      tierVariant: badgeVariant(dq.tier),
      label: tierLabel(dq.tier),
      explanation: dataQualityExplanation(dq),
      refresh: formatRelativeRefresh(dq.lastRefresh),
      warningCount: dq.warnings.length,
      warningsJoined: dq.warnings.join(' · '),
    };
  });
}
