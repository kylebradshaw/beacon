import { Component, computed, ElementRef, HostListener, OnInit } from '@angular/core';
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

const THEME_KEY = 'beacon-theme';

@Component({
  selector: 'app-toolbar',
  standalone: true,
  templateUrl: './toolbar.html',
  styleUrl: './toolbar.scss',
})
export class ToolbarComponent implements OnInit {
  readonly ageOptions = AGE_OPTIONS;
  readonly languageOptions = LANGUAGE_OPTIONS;
  readonly raceOptions = RACE_OPTIONS;
  readonly incomeOptions = INCOME_OPTIONS;
  readonly radiusOptions = RADIUS_OPTIONS;

  raceOpen = false;

  readonly raceSummary = computed(() => {
    const selected = this.filters.races();
    if (selected.size === 0) return 'All';
    if (selected.size === 1) {
      const key = Array.from(selected)[0];
      return RACE_OPTIONS.find((o) => o.value === key)?.label ?? 'All';
    }
    return `${selected.size} selected`;
  });

  isRaceSelected(key: RaceKey): boolean {
    return this.filters.races().has(key);
  }

  onRaceToggle(key: RaceKey): void {
    this.filters.toggleRace(key);
  }

  toggleRaceMenu(): void {
    this.raceOpen = !this.raceOpen;
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (this.raceOpen && !this.elRef.nativeElement.querySelector('.race-dropdown')?.contains(event.target as Node)) {
      this.raceOpen = false;
    }
  }

  constructor(
    readonly filters: FilterService,
    readonly mapCore: MapCoreService,
    private elRef: ElementRef,
  ) {}

  ngOnInit(): void {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') {
      this.applyTheme(saved);
    }
  }

  toggleTheme(): void {
    const next = this.mapCore.mapStyle() === 'dark' ? 'light' : 'dark';
    this.applyTheme(next);
  }

  private applyTheme(theme: 'dark' | 'light'): void {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem(THEME_KEY, theme);
    if (this.mapCore.mapStyle() !== theme) {
      this.mapCore.toggleStyle();
    }
  }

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

  onOpacityChange(event: Event): void {
    const value = (event.target as HTMLInputElement).valueAsNumber;
    this.filters.populationOpacity.set(value);
  }
}
