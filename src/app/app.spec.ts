import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { App } from './app';
import { MapCoreService } from './map/map-core.service';
import { PopulationLayerService } from './map/population-layer.service';

describe('App', () => {
  let fixture: ComponentFixture<App>;
  let component: App;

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

  it('should render the toolbar when viewport is wide enough', () => {
    component.isTooNarrow.set(false);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('app-toolbar')).toBeTruthy();
  });

  it('should render the map when viewport is wide enough', () => {
    component.isTooNarrow.set(false);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('app-map')).toBeTruthy();
  });

  it('should show responsive gate when viewport is too narrow', () => {
    component.isTooNarrow.set(true);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.responsive-gate')).toBeTruthy();
    expect(el.querySelector('app-toolbar')).toBeNull();
    expect(el.querySelector('app-map')).toBeNull();
  });

  it('should display guidance message in responsive gate', () => {
    component.isTooNarrow.set(true);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Please open on a larger screen');
  });
});
