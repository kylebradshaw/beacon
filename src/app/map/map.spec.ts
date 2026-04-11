import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MapComponent } from './map';
import { MapCoreService } from './map-core.service';
import { PopulationLayerService } from './population-layer.service';
import { FacilityLayerService } from './facility-layer.service';

describe('MapComponent', () => {
  let fixture: ComponentFixture<MapComponent>;
  let component: MapComponent;
  let mockMapCoreService: {
    initialize: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
  };
  let mockPopulationLayer: {
    addToMap: ReturnType<typeof vi.fn>;
    updateChoropleth: ReturnType<typeof vi.fn>;
    selectedTract: ReturnType<typeof signal>;
  };
  let mockFacilityLayer: {
    addToMap: ReturnType<typeof vi.fn>;
    updateRadius: ReturnType<typeof vi.fn>;
    selectedFacility: ReturnType<typeof signal>;
    radiusMiles: ReturnType<typeof signal>;
  };
  let mapOnHandler: Record<string, Function>;

  beforeEach(async () => {
    mapOnHandler = {};
    const fakeMap = {
      on: vi.fn((event: string, handler: Function) => {
        mapOnHandler[event] = handler;
      }),
    };

    mockMapCoreService = {
      initialize: vi.fn().mockReturnValue(fakeMap),
      destroy: vi.fn(),
    };

    mockPopulationLayer = {
      addToMap: vi.fn().mockResolvedValue(undefined),
      updateChoropleth: vi.fn(),
      selectedTract: signal(null),
    };

    mockFacilityLayer = {
      addToMap: vi.fn().mockResolvedValue(undefined),
      updateRadius: vi.fn(),
      selectedFacility: signal(null),
      radiusMiles: signal(null),
    };

    await TestBed.configureTestingModule({
      imports: [MapComponent],
      providers: [
        { provide: MapCoreService, useValue: mockMapCoreService },
        { provide: PopulationLayerService, useValue: mockPopulationLayer },
        { provide: FacilityLayerService, useValue: mockFacilityLayer },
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
    expect(mockMapCoreService.initialize).toHaveBeenCalledWith(
      expect.any(HTMLElement),
    );
  });

  it('should add population and facility layers on map load', () => {
    fixture.detectChanges();
    expect(mapOnHandler['load']).toBeDefined();
    mapOnHandler['load']();
    expect(mockPopulationLayer.addToMap).toHaveBeenCalled();
    expect(mockFacilityLayer.addToMap).toHaveBeenCalled();
  });

  it('should destroy map on component destroy', () => {
    fixture.detectChanges();
    component.ngOnDestroy();
    expect(mockMapCoreService.destroy).toHaveBeenCalled();
  });
});
