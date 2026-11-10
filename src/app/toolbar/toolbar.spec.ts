import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ToolbarComponent } from './toolbar';
import { FilterService } from '../filters/filter.service';
import { MapCoreService } from '../map/map-core.service';
import { ActiveStateDetectorService } from '../map/active-state-detector.service';
import { FacilityLayerService } from '../map/facility-layer.service';
import { BEACON_CONFIG_TOKEN } from '../beacon-config.token';
import { BEACON_CONFIG, type BeaconConfig } from '../beacon.config';

describe('ToolbarComponent', () => {
  let fixture: ComponentFixture<ToolbarComponent>;
  let component: ToolbarComponent;
  let filters: FilterService;
  let mockMapCore: { mapStyle: ReturnType<typeof signal>; toggleStyle: ReturnType<typeof vi.fn> };
  let mockActiveState: { activeState: ReturnType<typeof signal<string | null>> };
  let mockFacilityLayer: {
    adcVisible: ReturnType<typeof signal<boolean>>;
    hhVisible: ReturnType<typeof signal<boolean>>;
    toggleAdcVisibility: ReturnType<typeof vi.fn>;
    toggleHhVisibility: ReturnType<typeof vi.fn>;
  };

  async function createToolbar(config: BeaconConfig = BEACON_CONFIG): Promise<void> {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [ToolbarComponent],
      providers: [
        { provide: MapCoreService, useValue: mockMapCore },
        { provide: FacilityLayerService, useValue: mockFacilityLayer },
        { provide: ActiveStateDetectorService, useValue: mockActiveState },
        { provide: BEACON_CONFIG_TOKEN, useValue: config },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ToolbarComponent);
    component = fixture.componentInstance;
    filters = TestBed.inject(FilterService);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    localStorage.clear();

    mockMapCore = {
      mapStyle: signal<'dark' | 'light'>('dark'),
      toggleStyle: vi.fn(),
    };

    mockActiveState = {
      activeState: signal<string | null>('ma'),
    };

    mockFacilityLayer = {
      adcVisible: signal(true),
      hhVisible: signal(true),
      toggleAdcVisibility: vi.fn(),
      toggleHhVisibility: vi.fn(),
    };

    await createToolbar();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should display the Beacon wordmark', () => {
    const el: HTMLElement = fixture.nativeElement;
    const wordmark = el.querySelector('.wordmark');
    expect(wordmark?.textContent).toContain('Beacon');
  });

  it('should render desktop filter groups', () => {
    const filterGroups = fixture.nativeElement.querySelectorAll('.filters .filter-group');
    // Mode, Age, Language, Income, Radius, Layers, Opacity = 7 filter groups (Race is off by config)
    expect(filterGroups.length).toBe(7);
  });

  it('should render select triggers for Mode, Age, Language, Income, Radius', () => {
    const triggers = fixture.nativeElement.querySelectorAll('.filters .select-trigger');
    expect(triggers.length).toBe(5);
  });

  it('should not render the race / ethnicity filter while ethnicity is off', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.filters .race-trigger')).toBeNull();
    expect(el.querySelector('.filters')?.textContent).not.toContain('Race / Ethnicity');
  });

  it('should render opacity slider', () => {
    const slider = fixture.nativeElement.querySelector('.filters hlm-slider');
    expect(slider).toBeTruthy();
  });

  it('should update filter service on age change', () => {
    component.onAgeChange('age_pop75plus');
    expect(filters.ageBracket()).toBe('age_pop75plus');
  });

  it('should update filter service on language change', () => {
    component.onLanguageChange('language_chinese');
    expect(filters.language()).toBe('language_chinese');
  });

  it('should clear language filter when null passed', () => {
    filters.language.set('language_spanish');
    component.onLanguageChange(null);
    expect(filters.language()).toBeNull();
  });

  it('should update filter service on income change', () => {
    component.onIncomeChange('well-below');
    expect(filters.incomeBracket()).toBe('well-below');
  });

  it('should update filter service on radius change', () => {
    component.onRadiusChange('10');
    expect(filters.facilityRadius()).toBe(10);
  });

  it('should clear radius filter when null passed', () => {
    filters.facilityRadius.set(10);
    component.onRadiusChange(null);
    expect(filters.facilityRadius()).toBeNull();
  });

  it('should update filter service on opacity change', () => {
    component.onOpacityChange(0.5);
    expect(filters.populationOpacity()).toBe(0.5);
  });

  it('should toggle race selection', () => {
    component.onRaceToggle('race_whiteNonHispanic');
    expect(filters.races().has('race_whiteNonHispanic')).toBe(true);
    component.onRaceToggle('race_whiteNonHispanic');
    expect(filters.races().has('race_whiteNonHispanic')).toBe(false);
  });

  it('should compute race summary', () => {
    expect(component.raceSummary()).toBe('All');
    filters.toggleRace('race_whiteNonHispanic');
    expect(component.raceSummary()).toBe('White (non-Hispanic)');
    filters.toggleRace('race_blackNonHispanic');
    expect(component.raceSummary()).toBe('2 selected');
  });

  it('should call toggleStyle via toggleTheme', () => {
    component.toggleTheme();
    expect(mockMapCore.toggleStyle).toHaveBeenCalled();
  });

  it('should toggle dark class on document element', () => {
    document.documentElement.classList.add('dark');
    component.toggleTheme();
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(localStorage.getItem('beacon-theme')).toBe('light');
  });

  it('should persist theme preference to localStorage', () => {
    component.toggleTheme();
    expect(localStorage.getItem('beacon-theme')).toBeTruthy();
  });

  it('should default to dark theme on init', () => {
    component.ngOnInit();
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('beacon-theme')).toBe('dark');
  });

  // Mobile layout tests
  it('should render mobile controls section', () => {
    const mobileControls = fixture.nativeElement.querySelector('.mobile-controls');
    expect(mobileControls).toBeTruthy();
  });

  it('should render hamburger button in mobile controls', () => {
    const hamburger = fixture.nativeElement.querySelector('.mobile-controls .hamburger');
    expect(hamburger).toBeTruthy();
  });

  // Layer mode tests
  it('should update layerMode on button click', () => {
    component.onLayerModeChange('homecareGap');
    expect(filters.layerMode()).toBe('homecareGap');
  });

  it('should disable demographic filters in homecare mode', () => {
    filters.layerMode.set('homecareEligible');
    fixture.detectChanges();
    const disabledGroups = fixture.nativeElement.querySelectorAll('.filters .filters-disabled');
    // Age, Language, Income = 3 disabled groups (Race is off by config)
    expect(disabledGroups.length).toBe(3);
  });

  it('should enable demographic filters in population mode', () => {
    filters.layerMode.set('homecareEligible');
    fixture.detectChanges();
    filters.layerMode.set('population');
    fixture.detectChanges();
    const disabledGroups = fixture.nativeElement.querySelectorAll('.filters .filters-disabled');
    expect(disabledGroups.length).toBe(0);
  });

  it('demographicFiltersEnabled should be true in population mode', () => {
    expect(component.demographicFiltersEnabled()).toBe(true);
  });

  it('demographicFiltersEnabled should be false in homecare mode', () => {
    filters.layerMode.set('homecareGap');
    expect(component.demographicFiltersEnabled()).toBe(false);
  });

  // Facility layer toggle tests
  it('should render layer toggle checkboxes', () => {
    const toggles = fixture.nativeElement.querySelectorAll('.filters .layer-toggle');
    expect(toggles.length).toBe(2);
  });

  it('should call toggleAdcLayer on ADC checkbox change', () => {
    component.toggleAdcLayer();
    expect(mockFacilityLayer.toggleAdcVisibility).toHaveBeenCalled();
  });

  it('should call toggleHhLayer on HH checkbox change', () => {
    component.toggleHhLayer();
    expect(mockFacilityLayer.toggleHhVisibility).toHaveBeenCalled();
  });

  it('langToString returns "All" for null and label for known key', () => {
    expect(component.langToString(null)).toBe('All');
    expect(component.langToString('language_spanish' as any)).toBeTruthy();
  });

  it('incomeToString returns "All" for null and label for known key', () => {
    expect(component.incomeToString(null)).toBe('All');
    expect(component.incomeToString('well-below' as any)).toBeTruthy();
  });

  it('radiusToString returns "Off" for null and label for known key', () => {
    expect(component.radiusToString(null)).toBe('Off');
    expect(component.radiusToString('5')).toBeTruthy();
  });

  it('ageToString and layerModeToString return labels', () => {
    expect(component.ageToString('age_pop65plus' as any)).toBeTruthy();
    expect(component.layerModeToString('population' as any)).toBeTruthy();
  });

  it('isRaceSelected reflects filter state', () => {
    expect(component.isRaceSelected('race_whiteNonHispanic' as any)).toBe(false);
    filters.toggleRace('race_whiteNonHispanic' as any);
    expect(component.isRaceSelected('race_whiteNonHispanic' as any)).toBe(true);
  });

  it('toggleMobile flips the mobileOpen signal', () => {
    expect(component.mobileOpen()).toBe(false);
    component.toggleMobile();
    expect(component.mobileOpen()).toBe(true);
    component.toggleMobile();
    expect(component.mobileOpen()).toBe(false);
  });

  it('onAgeChange ignores null value', () => {
    filters.ageBracket.set('age_pop65plus' as any);
    component.onAgeChange(null);
    expect(filters.ageBracket()).toBe('age_pop65plus');
  });

  it('onLayerModeChange ignores null value', () => {
    filters.layerMode.set('population');
    component.onLayerModeChange(null);
    expect(filters.layerMode()).toBe('population');
  });

  describe('with ethnicity enabled', () => {
    beforeEach(async () => {
      await createToolbar({ ...BEACON_CONFIG, dataPoints: { ethnicity: true } });
    });

    it('should render race trigger', () => {
      const raceTrigger = fixture.nativeElement.querySelector('.filters .race-trigger');
      expect(raceTrigger).toBeTruthy();
      expect(raceTrigger.textContent).toContain('All');
    });

    it('should render 8 desktop filter groups including Race / Ethnicity', () => {
      const filterGroups = fixture.nativeElement.querySelectorAll('.filters .filter-group');
      expect(filterGroups.length).toBe(8);
    });

    it('should disable Age, Language, Race, Income in homecare mode', () => {
      filters.layerMode.set('homecareEligible');
      fixture.detectChanges();
      const disabledGroups = fixture.nativeElement.querySelectorAll('.filters .filters-disabled');
      expect(disabledGroups.length).toBe(4);
    });
  });

  it('renders mobile sheet content when toggled open', () => {
    component.mobileOpen.set(true);
    fixture.detectChanges();
    // Just verifying the branch executes without error
    expect(component.mobileOpen()).toBe(true);
  });
});
