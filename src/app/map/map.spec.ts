import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MapComponent } from './map';
import { MapCoreService } from './map-core.service';
import { PopulationLayerService } from './population-layer.service';
import { FacilityLayerService } from './facility-layer.service';
import { PhysicianLayerService } from './physician-layer.service';
import { ActiveStateDetectorService } from './active-state-detector.service';
import { DataQualityService } from './data-quality.service';
import { LOADED_STATE_KEYS } from '../state-registry';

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

    const mockDataQuality = {
      loadState: vi.fn().mockResolvedValue(undefined),
      get: vi.fn().mockReturnValue(null),
      byState: signal(new Map()),
    };

    await TestBed.configureTestingModule({
      imports: [MapComponent],
      providers: [
        { provide: MapCoreService, useValue: mockMapCore },
        { provide: PopulationLayerService, useValue: mockPopLayer },
        { provide: FacilityLayerService, useValue: mockFacLayer },
        { provide: PhysicianLayerService, useValue: mockPhysLayer },
        { provide: ActiveStateDetectorService, useValue: mockActiveState },
        { provide: DataQualityService, useValue: mockDataQuality },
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

  it('should attach the active-state detector before addLayers fires the first fetch', async () => {
    const order: string[] = [];
    const mockActiveState = TestBed.inject(ActiveStateDetectorService) as unknown as {
      attach: ReturnType<typeof vi.fn>;
      activeState: ReturnType<typeof signal>;
    };
    mockActiveState.attach.mockImplementation(() => order.push('attach'));
    mockPopLayer.addToMap.mockImplementation(async () => {
      order.push('addToMap');
    });

    fixture.detectChanges();
    await mapHandlers['load'][0]();

    expect(order[0]).toBe('attach');
    expect(order).toContain('addToMap');
    expect(order.indexOf('attach')).toBeLessThan(order.indexOf('addToMap'));
  });

  it('should pass active state as the bootstrap seed (only that state, not LOADED_STATE_KEYS)', async () => {
    const mockActiveState = TestBed.inject(ActiveStateDetectorService) as unknown as {
      attach: ReturnType<typeof vi.fn>;
      activeState: ReturnType<typeof signal>;
    };
    // Simulate attach() resolving to MA as the active state.
    mockActiveState.attach.mockImplementation(() => mockActiveState.activeState.set('ma'));

    fixture.detectChanges();
    await mapHandlers['load'][0]();

    expect(mockPopLayer.addToMap).toHaveBeenCalledWith(expect.anything(), ['ma']);
    expect(mockFacLayer.addToMap).toHaveBeenCalledWith(expect.anything(), ['ma']);
    expect(mockPhysLayer.load).toHaveBeenCalledWith(['ma']);
  });

  it('should fall back to LOADED_STATE_KEYS when no active state is detected', async () => {
    const mockActiveState = TestBed.inject(ActiveStateDetectorService) as unknown as {
      attach: ReturnType<typeof vi.fn>;
      activeState: ReturnType<typeof signal>;
    };
    // attach() leaves activeState at null (e.g. viewport center outside every bbox)
    mockActiveState.attach.mockImplementation(() => {});

    fixture.detectChanges();
    await mapHandlers['load'][0]();

    expect(mockPopLayer.addToMap).toHaveBeenCalledWith(expect.anything(), LOADED_STATE_KEYS);
    expect(mockFacLayer.addToMap).toHaveBeenCalledWith(expect.anything(), LOADED_STATE_KEYS);
    expect(mockPhysLayer.load).toHaveBeenCalledWith(LOADED_STATE_KEYS);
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

  it('renders the tract detail panel when a tract is selected', () => {
    fixture.detectChanges();
    mockPopLayer.selectedTract.set({ geoid: '25001010100', name: 'tract' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-tract-detail')).toBeTruthy();
  });

  it('renders the facility detail panel when a facility is selected', () => {
    fixture.detectChanges();
    mockFacLayer.selectedFacility.set({ name: 'Golden Way' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-facility-detail')).toBeTruthy();
  });

  it('renders the methodology panel when showMethodology=true', () => {
    fixture.detectChanges();
    component.showMethodology.set(true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-methodology-panel')).toBeTruthy();
  });

  it('should fire DataQualityService.loadState when active state changes', async () => {
    const mockActiveState = TestBed.inject(ActiveStateDetectorService) as unknown as {
      attach: ReturnType<typeof vi.fn>;
      activeState: ReturnType<typeof signal>;
    };
    const mockDQ = TestBed.inject(DataQualityService) as unknown as {
      loadState: ReturnType<typeof vi.fn>;
    };

    fixture.detectChanges();
    await mapHandlers['load'][0]();

    mockDQ.loadState.mockClear();
    mockActiveState.activeState.set('oh');
    fixture.detectChanges();

    expect(mockDQ.loadState).toHaveBeenCalledWith('oh');
  });
});
