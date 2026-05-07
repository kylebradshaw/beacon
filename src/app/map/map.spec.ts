import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MapComponent } from './map';
import { MapCoreService } from './map-core.service';
import { PopulationLayerService } from './population-layer.service';
import { FacilityLayerService } from './facility-layer.service';
import { PhysicianLayerService } from './physician-layer.service';
import { ActiveStateDetectorService } from './active-state-detector.service';

describe('MapComponent', () => {
  let fixture: ComponentFixture<MapComponent>;
  let component: MapComponent;
  let mockMapCore: {
    initialize: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
    mapStyle: ReturnType<typeof signal<'dark' | 'light'>>;
    toggleStyle: ReturnType<typeof vi.fn>;
  };
  let mockPopLayer: {
    addToMap: ReturnType<typeof vi.fn>;
    loadState: ReturnType<typeof vi.fn>;
    updateChoropleth: ReturnType<typeof vi.fn>;
    selectedTract: ReturnType<typeof signal>;
    selectedTractCentroid: ReturnType<typeof signal>;
    clearSelection: ReturnType<typeof vi.fn>;
    isLoaded: ReturnType<typeof vi.fn>;
    resetLoaded: ReturnType<typeof vi.fn>;
  };
  let mockFacLayer: {
    addToMap: ReturnType<typeof vi.fn>;
    loadState: ReturnType<typeof vi.fn>;
    updateRadius: ReturnType<typeof vi.fn>;
    selectedFacility: ReturnType<typeof signal>;
    radiusMiles: ReturnType<typeof signal>;
    isLoaded: ReturnType<typeof vi.fn>;
    resetLoaded: ReturnType<typeof vi.fn>;
  };
  let mockPhysLayer: {
    load: ReturnType<typeof vi.fn>;
    loadState: ReturnType<typeof vi.fn>;
    loaded: ReturnType<typeof signal<boolean>>;
    findWithinRadius: ReturnType<typeof vi.fn>;
  };
  let mapHandlers: Record<string, Function[]>;

  beforeEach(async () => {
    mapHandlers = {};
    const fakeMap = {
      on: vi.fn((event: string, handler: Function) => {
        if (!mapHandlers[event]) mapHandlers[event] = [];
        mapHandlers[event].push(handler);
      }),
    };

    mockMapCore = {
      initialize: vi.fn().mockReturnValue(fakeMap),
      destroy: vi.fn(),
      mapStyle: signal<'dark' | 'light'>('dark'),
      toggleStyle: vi.fn(),
    };

    mockPopLayer = {
      addToMap: vi.fn().mockResolvedValue(undefined),
      loadState: vi.fn().mockResolvedValue(undefined),
      updateChoropleth: vi.fn(),
      selectedTract: signal(null),
      selectedTractCentroid: signal(null),
      clearSelection: vi.fn(),
      isLoaded: vi.fn().mockReturnValue(false),
      resetLoaded: vi.fn(),
    };

    mockFacLayer = {
      addToMap: vi.fn().mockResolvedValue(undefined),
      loadState: vi.fn().mockResolvedValue(undefined),
      updateRadius: vi.fn(),
      selectedFacility: signal(null),
      radiusMiles: signal(null),
      isLoaded: vi.fn().mockReturnValue(false),
      resetLoaded: vi.fn(),
    };

    mockPhysLayer = {
      load: vi.fn().mockResolvedValue(undefined),
      loadState: vi.fn().mockResolvedValue(undefined),
      loaded: signal(false),
      findWithinRadius: vi.fn().mockReturnValue([]),
    };

    const mockActiveState = {
      attach: vi.fn(),
      activeState: signal(null),
    };

    await TestBed.configureTestingModule({
      imports: [MapComponent],
      providers: [
        { provide: MapCoreService, useValue: mockMapCore },
        { provide: PopulationLayerService, useValue: mockPopLayer },
        { provide: FacilityLayerService, useValue: mockFacLayer },
        { provide: PhysicianLayerService, useValue: mockPhysLayer },
        { provide: ActiveStateDetectorService, useValue: mockActiveState },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(MapComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should initialize map on view init', () => {
    fixture.detectChanges();
    expect(mockMapCore.initialize).toHaveBeenCalledWith(
      expect.any(HTMLElement),
    );
  });

  it('should add population and facility layers on map load', async () => {
    fixture.detectChanges();
    expect(mapHandlers['load']).toBeDefined();
    await mapHandlers['load'][0]();
    expect(mockPopLayer.addToMap).toHaveBeenCalled();
    expect(mockFacLayer.addToMap).toHaveBeenCalled();
  });

  it('should re-add layers on style change', async () => {
    fixture.detectChanges();
    await mapHandlers['load'][0]();
    mockPopLayer.isLoaded.mockReturnValue(true);
    mockPopLayer.addToMap.mockClear();
    mockFacLayer.addToMap.mockClear();

    const styleLoadHandler = mapHandlers['style.load'][0];
    await styleLoadHandler();

    expect(mockPopLayer.resetLoaded).toHaveBeenCalled();
    expect(mockFacLayer.resetLoaded).toHaveBeenCalled();
    expect(mockPopLayer.addToMap).toHaveBeenCalled();
    expect(mockFacLayer.addToMap).toHaveBeenCalled();
  });

  it('should not re-add layers on initial style.load', async () => {
    fixture.detectChanges();
    const styleLoadHandler = mapHandlers['style.load'][0];
    await styleLoadHandler();
    expect(mockPopLayer.resetLoaded).not.toHaveBeenCalled();
  });

  it('should destroy map on component destroy', () => {
    fixture.detectChanges();
    component.ngOnDestroy();
    expect(mockMapCore.destroy).toHaveBeenCalled();
  });
});
