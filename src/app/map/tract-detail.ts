import { Component, Input, Output, EventEmitter } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { AGE_OPTIONS, LANGUAGE_OPTIONS } from '../filters/filter.types';
import { HlmOverlayCard } from '../ui/overlay-card';
import { GeriatricProvidersPanelComponent } from './geriatric-providers-panel';

export interface TractProperties {
  geoid: string;
  name: string;
  totalPop: number;
  age_pop65plus: number;
  age_pop70plus: number;
  age_pop75plus: number;
  age_pop80plus: number;
  age_pop85plus: number;
  income_median: number;
  poverty_total: number;
  poverty_totalInPoverty: number;
  poverty_pop65plusInPoverty: number;
  housing_medianGrossRent: number;
  housing_medianHomeValue: number;
  race_total: number;
  race_whiteNonHispanic: number;
  race_blackNonHispanic: number;
  race_asianNonHispanic: number;
  race_hispanicLatino: number;
  language_total: number;
  language_englishOnly: number;
  language_spanish: number;
  language_frenchHaitianCajun: number;
  language_russianPolishSlavic: number;
  language_otherIndoEuropean: number;
  language_chinese: number;
  language_vietnamese: number;
  language_tagalog: number;
  language_otherAsianPacific: number;
  language_arabic: number;
  areaLandSqMi: number;
  pop65plusDensity: number;
  homecareEligible: number | null;
  homecareReceiving: number | null;
  homecareGap: number | null;
  homecareConfidenceLow: number | null;
  homecareConfidenceHigh: number | null;
  homecareMissingFields: string;
}

@Component({
  selector: 'app-tract-detail',
  standalone: true,
  imports: [DecimalPipe, HlmOverlayCard, GeriatricProvidersPanelComponent],
  templateUrl: './tract-detail.html',
  styleUrl: './tract-detail.scss',
})
export class TractDetailComponent {
  @Input({ required: true }) tract!: TractProperties;
  @Input() centroid: { lat: number; lng: number } | null = null;
  @Output() closed = new EventEmitter<void>();
  @Output() methodologyRequested = new EventEmitter<void>();

  readonly ageRows = AGE_OPTIONS;
  readonly languageRows = LANGUAGE_OPTIONS;

  get tractLabel(): string {
    return this.tract.name.replace('Census Tract ', 'Tract ');
  }

  get censusReporterUrl(): string {
    return `https://censusreporter.org/profiles/14000US${this.tract.geoid}/`;
  }

  getAgePop(key: string): number {
    return (this.tract as unknown as Record<string, unknown>)[key] as number ?? 0;
  }

  getLanguagePop(key: string): number {
    return (this.tract as unknown as Record<string, unknown>)[key] as number ?? 0;
  }

  get topLanguages(): { label: string; count: number }[] {
    return this.languageRows
      .map((l) => ({ label: l.label, count: this.getLanguagePop(l.value) }))
      .filter((l) => l.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }

  formatIncome(val: number): string {
    if (val >= 1000) return `$${Math.round(val / 1000)}k`;
    return `$${val}`;
  }

  get gapPercent(): number {
    if (!this.tract.homecareEligible || this.tract.homecareGap === null) return 0;
    return (this.tract.homecareGap / this.tract.homecareEligible) * 100;
  }
}
