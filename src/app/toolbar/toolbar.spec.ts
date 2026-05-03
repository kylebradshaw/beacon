import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ToolbarComponent } from './toolbar';
import { FilterService } from '../filters/filter.service';
import { MapCoreService } from '../map/map-core.service';
import { AnchorNavigatorService } from '../map/anchor-navigator.service';
import { ActiveStateDetectorService } from '../map/active-state-detector.service';
import { FacilityLayerService } from '../map/facility-layer.service';
import { ALL_ANCHORS } from '../state-registry';

describe('ToolbarComponent', () => {
  let fixture: ComponentFixture<ToolbarComponent>;
  let component: ToolbarComponent;
  let filters: FilterService;
  let mockMapCore: { mapStyle: ReturnType<typeof signal>; toggleStyle: ReturnType<typeof vi.fn> };
  let mockAnchorNav: {
    anchors: typeof ALL_ANCHORS;
    currentIndex: ReturnType<typeof signal<number>>;
    flyTo: ReturnType<typeof vi.fn>;
    next: ReturnType<typeof vi.fn>;
    prev: ReturnType<typeof vi.fn>;
  };
  let mockActiveState: { activeState: ReturnType<typeof signal<string | null>> };
  let mockFacilityLayer: {
    adcVisible: ReturnType<typeof signal<boolean>>;
    hhVisible: ReturnType<typeof signal<boolean>>;
    toggleAdcVisibility: ReturnType<typeof vi.fn>;
    toggleHhVisibility: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    localStorage.clear();

    mockMapCore = {
      mapStyle: signal<'dark' | 'light'>('dark'),
      toggleStyle: vi.fn(),
    };

    mockAnchorNav = {
      anchors: ALL_ANCHORS,
      currentIndex: signal(0),
      flyTo: vi.fn(),
      next: vi.fn(),
      prev: vi.fn(),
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

    await TestBed.configureTestingModule({
      imports: [ToolbarComponent],
      providers: [
        { provide: MapCoreService, useValue: mockMapCore },
        { provide: FacilityLayerService, useValue: mockFacilityLayer },
        { provide: AnchorNavigatorService, useValue: mockAnchorNav },
        { provide: ActiveStateDetectorService, useValue: mockActiveState },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ToolbarComponent);
    component = fixture.componentInstance;
    filters = TestBed.inject(FilterService);
    fixture.detectChanges();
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
    // Age, Language, Race, Income, Radius, Opacity = 6 filter groups
    expect(filterGroups.length).toBeGreaterThanOrEqual(6);
  });

  it('should render select triggers for Age, Language, Income, Radius', () => {
    const triggers = fixture.nativeElement.querySelectorAll('.filters .select-trigger');
    expect(triggers.length).toBe(4);
  });

  it('should render race trigger', () => {
    const raceTrigger = fixture.nativeElement.querySelector('.filters .race-trigger');
    expect(raceTrigger).toBeTruthy();
    expect(raceTrigger.textContent).toContain('All');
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

  it('should render mobile controls section with hamburger', () => {
    const hamburger = fixture.nativeElement.querySelector('.mobile-controls .hamburger');
    expect(hamburger).toBeTruthy();
  });

  // Anchor dots
  it('should render three anchor dots', () => {
    const dots = fixture.nativeElement.querySelectorAll('.anchor-dot');
    expect(dots.length).toBe(3);
  });

  it('should mark first dot as active by default', () => {
    const dots = fixture.nativeElement.querySelectorAll('.anchor-dot');
    expect(dots[0].classList.contains('active')).toBe(true);
    expect(dots[1].classList.contains('active')).toBe(false);
  });

  it('should call flyTo on dot click', () => {
    const dots = fixture.nativeElement.querySelectorAll('.anchor-dot');
    dots[1].click();
    expect(mockAnchorNav.flyTo).toHaveBeenCalledWith(1);
  });

  it('should call next() on Ctrl+ArrowRight', () => {
    const event = new KeyboardEvent('keydown', { key: 'ArrowRight', ctrlKey: true });
    component.onKeydown(event);
    expect(mockAnchorNav.next).toHaveBeenCalled();
  });

  it('should call prev() on Ctrl+ArrowLeft', () => {
    const event = new KeyboardEvent('keydown', { key: 'ArrowLeft', ctrlKey: true });
    component.onKeydown(event);
    expect(mockAnchorNav.prev).toHaveBeenCalled();
  });

  it('should NOT call next/prev on plain arrow keys', () => {
    const event = new KeyboardEvent('keydown', { key: 'ArrowRight', ctrlKey: false });
    component.onKeydown(event);
    expect(mockAnchorNav.next).not.toHaveBeenCalled();
    expect(mockAnchorNav.prev).not.toHaveBeenCalled();
  });

  it('should set aria-label on anchor dots', () => {
    const dots = fixture.nativeElement.querySelectorAll('.anchor-dot');
    expect(dots[0].getAttribute('aria-label')).toBe('Golden Way');
    expect(dots[1].getAttribute('aria-label')).toBe('Monteagle');
    expect(dots[2].getAttribute('aria-label')).toBe('Tracy City');
  });

  // Layer mode tests
  it('should render layer mode buttons', () => {
    const buttons = fixture.nativeElement.querySelectorAll('.layer-mode-btn');
    expect(buttons.length).toBeGreaterThanOrEqual(4);
    expect(buttons[0].textContent).toContain('Population');
  });

  it('should mark Population as active by default', () => {
    const buttons = fixture.nativeElement.querySelectorAll('.filters .layer-mode-btn');
    expect(buttons[0].classList.contains('active')).toBe(true);
    expect(buttons[1].classList.contains('active')).toBe(false);
  });

  it('should update layerMode on button click', () => {
    component.onLayerModeChange('homecareGap');
    expect(filters.layerMode()).toBe('homecareGap');
  });

  it('should switch active button when layerMode changes', () => {
    filters.layerMode.set('homecareGap');
    fixture.detectChanges();
    const buttons = fixture.nativeElement.querySelectorAll('.filters .layer-mode-btn');
    expect(buttons[0].classList.contains('active')).toBe(false);
    expect(buttons[3].classList.contains('active')).toBe(true);
  });

  it('should disable demographic filters in homecare mode', () => {
    filters.layerMode.set('homecareEligible');
    fixture.detectChanges();
    const disabledGroups = fixture.nativeElement.querySelectorAll('.filters .filters-disabled');
    // Age, Language, Race, Income = 4 disabled groups
    expect(disabledGroups.length).toBeGreaterThanOrEqual(4);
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
});
