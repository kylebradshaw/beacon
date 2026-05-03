import { Component, computed, HostListener, OnInit, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FilterService } from '../filters/filter.service';
import { MapCoreService } from '../map/map-core.service';
import { AnchorNavigatorService } from '../map/anchor-navigator.service';
import { ActiveStateDetectorService, detectState } from '../map/active-state-detector.service';
import { STATE_REGISTRY, type StateKey } from '../state-registry';
import {
  type AgeBracket,
  type LanguageKey,
  type RaceKey,
  type IncomeBracket,
  type LayerMode,
  AGE_OPTIONS,
  LANGUAGE_OPTIONS,
  RACE_OPTIONS,
  INCOME_OPTIONS,
  RADIUS_OPTIONS,
  LAYER_MODE_OPTIONS,
} from '../filters/filter.types';
import { FacilityLayerService, type RadiusMiles } from '../map/facility-layer.service';
import { BrnPopover, BrnPopoverContent, BrnPopoverTrigger } from '@spartan-ng/brain/popover';
import {
  BrnSelect,
  BrnSelectContent,
  BrnSelectItem,
  BrnSelectList,
  BrnSelectTrigger,
  BrnSelectTriggerWrapper,
  BrnSelectValue,
} from '@spartan-ng/brain/select';
// BrnCheckbox removed — using custom checkbox visuals in race menu
import { BrnSheet, BrnSheetContent, BrnSheetTrigger } from '@spartan-ng/brain/sheet';
import { HlmSelectImports } from '../ui/select';
import { HlmSlider } from '../ui/slider';
import { HlmSheetContent, HlmSheetOverlay, HlmSheetTitle, HlmSheetClose } from '../ui/sheet';
import { SearchJumpComponent } from './search-jump';

const THEME_KEY = 'beacon-theme';

const AGE_LABEL_MAP = new Map(AGE_OPTIONS.map((o) => [o.value, o.label]));
const LANG_LABEL_MAP = new Map(LANGUAGE_OPTIONS.map((o) => [o.value, o.label]));
const INCOME_LABEL_MAP = new Map(INCOME_OPTIONS.map((o) => [o.value, o.label]));
const RADIUS_LABEL_MAP = new Map(RADIUS_OPTIONS.map((o) => [o.value, o.label]));
const LAYER_MODE_LABEL_MAP = new Map(LAYER_MODE_OPTIONS.map((o) => [o.value, o.label]));

@Component({
  selector: 'app-toolbar',
  standalone: true,
  imports: [
    DecimalPipe,
    // Brain primitives
    BrnPopover,
    BrnPopoverContent,
    BrnPopoverTrigger,
    BrnSelect,
    BrnSelectContent,
    BrnSelectItem,
    BrnSelectList,
    BrnSelectTrigger,
    BrnSelectTriggerWrapper,
    BrnSelectValue,
    BrnSheet,
    BrnSheetContent,
    BrnSheetTrigger,
    // Helm styling
    ...HlmSelectImports,
    HlmSlider,
    HlmSheetContent,
    HlmSheetOverlay,
    HlmSheetTitle,
    HlmSheetClose,
    SearchJumpComponent,
  ],
  templateUrl: './toolbar.html',
  styleUrl: './toolbar.scss',
})
export class ToolbarComponent implements OnInit {
  readonly ageOptions = AGE_OPTIONS;
  readonly languageOptions = LANGUAGE_OPTIONS;
  readonly raceOptions = RACE_OPTIONS;
  readonly incomeOptions = INCOME_OPTIONS;
  readonly radiusOptions = RADIUS_OPTIONS;
  readonly layerModeOptions = LAYER_MODE_OPTIONS;

  readonly demographicFiltersEnabled = computed(() => this.filters.layerMode() === 'population');

  readonly ageToString = (val: AgeBracket) => AGE_LABEL_MAP.get(val) ?? val;
  readonly langToString = (val: LanguageKey | null) => (val ? LANG_LABEL_MAP.get(val) ?? val : 'All');
  readonly incomeToString = (val: IncomeBracket | null) => (val ? INCOME_LABEL_MAP.get(val) ?? val : 'All');
  readonly radiusToString = (val: string | null) => (val ? RADIUS_LABEL_MAP.get(val) ?? val : 'Off');
  readonly layerModeToString = (val: LayerMode) => LAYER_MODE_LABEL_MAP.get(val) ?? val;

  readonly raceSummary = computed(() => {
    const selected = this.filters.races();
    if (selected.size === 0) return 'All';
    if (selected.size === 1) {
      const key = Array.from(selected)[0];
      return RACE_OPTIONS.find((o) => o.value === key)?.label ?? 'All';
    }
    return `${selected.size} selected`;
  });

  readonly mobileOpen = signal(false);

  isRaceSelected(key: RaceKey): boolean {
    return this.filters.races().has(key);
  }

  onRaceToggle(key: RaceKey): void {
    this.filters.toggleRace(key);
  }

  readonly anchorNav: AnchorNavigatorService;
  readonly activeStateDetector: ActiveStateDetectorService;

  /** Which state each anchor dot belongs to, for styling the active-state highlight. */
  readonly anchorStates: StateKey[];

  constructor(
    readonly filters: FilterService,
    readonly mapCore: MapCoreService,
    readonly facilityLayer: FacilityLayerService,
    anchorNav: AnchorNavigatorService,
    activeStateDetector: ActiveStateDetectorService,
  ) {
    this.anchorNav = anchorNav;
    this.activeStateDetector = activeStateDetector;

    // Pre-compute which state each anchor belongs to (by checking its coords against bounds).
    this.anchorStates = anchorNav.anchors.map(
      (a) => detectState(a.lat, a.lng) ?? 'ma',
    );
  }

  @HostListener('document:keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    if (!event.ctrlKey) return;
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.anchorNav.next();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.anchorNav.prev();
    }
  }

  ngOnInit(): void {
    // Default to dark; theme toggle is hidden but functionality preserved
    this.applyTheme('dark');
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

  onAgeChange(value: AgeBracket | null): void {
    if (value) this.filters.ageBracket.set(value);
  }

  onLanguageChange(value: LanguageKey | null): void {
    this.filters.language.set(value);
  }

  onIncomeChange(value: IncomeBracket | null): void {
    this.filters.incomeBracket.set(value);
  }

  onRadiusChange(value: string | null): void {
    this.filters.facilityRadius.set(value ? (Number(value) as RadiusMiles) : null);
  }

  onLayerModeChange(value: LayerMode | null): void {
    if (value) this.filters.layerMode.set(value);
  }

  onOpacityChange(value: number): void {
    this.filters.populationOpacity.set(value);
  }

  toggleAdcLayer(): void {
    this.facilityLayer.toggleAdcVisibility();
  }

  toggleHhLayer(): void {
    this.facilityLayer.toggleHhVisibility();
  }

  toggleMobile(): void {
    this.mobileOpen.update((v) => !v);
  }
}
