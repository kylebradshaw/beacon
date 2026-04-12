import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ToolbarComponent } from './toolbar';
import { FilterService } from '../filters/filter.service';
import { MapCoreService } from '../map/map-core.service';

describe('ToolbarComponent', () => {
  let fixture: ComponentFixture<ToolbarComponent>;
  let component: ToolbarComponent;
  let filters: FilterService;
  let mockMapCore: { mapStyle: ReturnType<typeof signal>; toggleStyle: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    localStorage.clear();

    mockMapCore = {
      mapStyle: signal<'dark' | 'light'>('dark'),
      toggleStyle: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [ToolbarComponent],
      providers: [
        { provide: MapCoreService, useValue: mockMapCore },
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

  it('should render a visible style toggle button', () => {
    const btn = fixture.nativeElement.querySelector('.filters .style-toggle');
    expect(btn).toBeTruthy();
    expect(btn.textContent.trim()).toBe('Light');
  });

  it('should call toggleStyle when theme toggle is clicked', () => {
    const btn: HTMLButtonElement = fixture.nativeElement.querySelector('.filters .style-toggle');
    btn.click();
    expect(mockMapCore.toggleStyle).toHaveBeenCalled();
  });

  it('should show Dark label when in light mode', () => {
    mockMapCore.mapStyle.set('light');
    fixture.detectChanges();
    const btn = fixture.nativeElement.querySelector('.filters .style-toggle');
    expect(btn.textContent.trim()).toBe('Dark');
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

  it('should restore saved theme on init', () => {
    localStorage.setItem('beacon-theme', 'light');
    component.ngOnInit();
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(mockMapCore.toggleStyle).toHaveBeenCalled();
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

  it('should render mobile theme toggle', () => {
    const btn = fixture.nativeElement.querySelector('.mobile-controls .style-toggle');
    expect(btn).toBeTruthy();
  });
});
