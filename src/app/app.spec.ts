import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { App } from './app';
import { MapCoreService } from './map/map-core.service';
import { PopulationLayerService } from './map/population-layer.service';
import { AuthService } from './auth/auth.service';

describe('App', () => {
  let fixture: ComponentFixture<App>;
  let component: App;
  let mockAuth: { isAuthenticated: ReturnType<typeof signal>; error: ReturnType<typeof signal>; loading: ReturnType<typeof signal>; login: ReturnType<typeof vi.fn>; logout: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    const fakeMap = {
      on: vi.fn(),
    };
    const mockMapCoreService = {
      initialize: vi.fn().mockReturnValue(fakeMap),
      destroy: vi.fn(),
      mapStyle: signal('dark'),
      toggleStyle: vi.fn(),
    };
    const mockPopulationLayer = {
      addToMap: vi.fn().mockResolvedValue(undefined),
      updateChoropleth: vi.fn(),
      selectedTract: signal(null),
      isLoaded: vi.fn().mockReturnValue(false),
      resetLoaded: vi.fn(),
    };
    mockAuth = {
      isAuthenticated: signal(true),
      error: signal<string | null>(null),
      loading: signal(false),
      login: vi.fn(),
      logout: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        { provide: MapCoreService, useValue: mockMapCoreService },
        { provide: PopulationLayerService, useValue: mockPopulationLayer },
        { provide: AuthService, useValue: mockAuth },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(App);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should show login when not authenticated', () => {
    mockAuth.isAuthenticated.set(false);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('app-login')).toBeTruthy();
    expect(el.querySelector('app-toolbar')).toBeNull();
    expect(el.querySelector('app-map')).toBeNull();
  });

  it('should render the toolbar when authenticated and viewport is wide enough', () => {
    mockAuth.isAuthenticated.set(true);
    component.isTooNarrow.set(false);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('app-toolbar')).toBeTruthy();
  });

  it('should render the map when authenticated and viewport is wide enough', () => {
    mockAuth.isAuthenticated.set(true);
    component.isTooNarrow.set(false);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('app-map')).toBeTruthy();
  });

  it('should show responsive gate when authenticated but viewport is too narrow', () => {
    mockAuth.isAuthenticated.set(true);
    component.isTooNarrow.set(true);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.responsive-gate')).toBeTruthy();
    expect(el.querySelector('app-toolbar')).toBeNull();
    expect(el.querySelector('app-map')).toBeNull();
  });

  it('should display guidance message in responsive gate', () => {
    mockAuth.isAuthenticated.set(true);
    component.isTooNarrow.set(true);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Please open on a larger screen');
  });

  it('should prioritize login gate over responsive gate', () => {
    mockAuth.isAuthenticated.set(false);
    component.isTooNarrow.set(true);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('app-login')).toBeTruthy();
    expect(el.querySelector('.responsive-gate')).toBeNull();
  });
});
