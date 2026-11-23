import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { App } from './app';
import { MapCoreService } from './map/map-core.service';
import { PopulationLayerService } from './map/population-layer.service';

describe('App', () => {
  let fixture: ComponentFixture<App>;
  let component: App;

  beforeEach(async () => {
    window.matchMedia = vi.fn().mockReturnValue({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }) as unknown as typeof window.matchMedia;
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

    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        { provide: MapCoreService, useValue: mockMapCoreService },
        { provide: PopulationLayerService, useValue: mockPopulationLayer },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(App);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should render the toolbar, map, and orientation banner with no login gate', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('app-login')).toBeNull();
    expect(el.querySelector('app-toolbar')).toBeTruthy();
    expect(el.querySelector('app-map')).toBeTruthy();
    expect(el.querySelector('app-orientation-banner')).toBeTruthy();
  });
});
