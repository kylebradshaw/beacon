import { Component } from '@angular/core';
import { FilterService } from '../filters/filter.service';
import { MapCoreService } from '../map/map-core.service';
import {
  type AgeBracket,
  type LanguageKey,
  type RaceKey,
  type IncomeBracket,
  AGE_OPTIONS,
  LANGUAGE_OPTIONS,
  RACE_OPTIONS,
  INCOME_OPTIONS,
  RADIUS_OPTIONS,
} from '../filters/filter.types';
import type { RadiusMiles } from '../map/facility-layer.service';

@Component({
  selector: 'app-toolbar',
  standalone: true,
  templateUrl: './toolbar.html',
  styleUrl: './toolbar.scss',
})
export class ToolbarComponent {
  readonly ageOptions = AGE_OPTIONS;
  readonly languageOptions = LANGUAGE_OPTIONS;
  readonly raceOptions = RACE_OPTIONS;
  readonly incomeOptions = INCOME_OPTIONS;
  readonly radiusOptions = RADIUS_OPTIONS;

  isRaceSelected(key: RaceKey): boolean {
    return this.filters.races().has(key);
  }

  onRaceToggle(key: RaceKey): void {
    this.filters.toggleRace(key);
  }

  constructor(
    readonly filters: FilterService,
    readonly mapCore: MapCoreService,
  ) {}

  onAgeChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value as AgeBracket;
    this.filters.ageBracket.set(value);
  }

  onLanguageChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.filters.language.set(value === '' ? null : (value as LanguageKey));
  }

  onIncomeChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.filters.incomeBracket.set(value === '' ? null : (value as IncomeBracket));
  }

  onRadiusChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.filters.facilityRadius.set(value === '' ? null : (Number(value) as RadiusMiles));
  }
}
