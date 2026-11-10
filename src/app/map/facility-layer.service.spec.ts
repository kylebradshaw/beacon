import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  FacilityLayerService,
  FACILITY_SOURCE_ID,
  FACILITY_ADC_LAYER_ID,
  FACILITY_HH_LAYER_ID,
  FACILITY_POINTS_LAYER_ID,
  FACILITY_RADIUS_SOURCE_ID,
  FACILITY_RADIUS_LAYER_ID,
  FACILITY_RADIUS_LINE_LAYER_ID,
  buildRadiusGeoJson,
} from './facility-layer.service';
import type { FeatureCollection, Point } from 'geojson';
import type { FacilityProperties } from './facility-layer.service';

function createMockMap() {
  const handlers: Record<string, Function[]> = {};
  const sources: Record<string, { setData: ReturnType<typeof vi.fn> }> = {};
  const layoutProps: Record<string, Record<string, unknown>> = {};
  return {
    addSource: vi.fn((id: string) => {
      sources[id] = { setData: vi.fn() };
    }),
    addLayer: vi.fn(),
    getSource: vi.fn((id: string) => sources[id]),
    getCanvas: vi.fn().mockReturnValue({ style: {} }),
    queryRenderedFeatures: vi.fn().mockReturnValue([]),
    on: vi.fn((event: string, layerOrHandler: string | Function, handler?: Function) => {
      const key = handler ? `${event}:${layerOrHandler}` : event;
      const fn = handler ?? (layerOrHandler as Function);
      (handlers[key] ??= []).push(fn);
    }),
    setPaintProperty: vi.fn(),
    setLayoutProperty: vi.fn((layerId: string, prop: string, value: unknown) => {
      (layoutProps[layerId] ??= {})[prop] = value;
    }),
    _handlers: handlers,
    _sources: sources,
    _layoutProps: layoutProps,
  };
}

const MOCK_GEOJSON: FeatureCollection<Point, FacilityProperties> = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: {
        name: 'Test ADC',
        address: '123 Main St',
        city: 'Boston',
        zip: '02101',
        capacity: 40,
        serviceType: 'adult-daycare',
        pop65plus_5mi: 10000,
        pop65plus_10mi: 30000,
        pop65plus_15mi: 60000,
      },
      geometry: { type: 'Point', coordinates: [-71.06, 42.36] },
    },
    {
      type: 'Feature',
      properties: {
        name: 'Test HH',
        address: '456 Oak Ave',
        city: 'Boston',
        zip: '02102',
        capacity: 0,
        serviceType: 'home-health',
        pop65plus_5mi: 10000,
        pop65plus_10mi: 30000,
        pop65plus_15mi: 60000,
      },
      geometry: { type: 'Point', coordinates: [-71.07, 42.37] },
    },
  ],
};

describe('FacilityLayerService', () => {
  let service: FacilityLayerService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(FacilityLayerService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
    expect(service.isLoaded()).toBe(false);
  });

  function flushFacilityRequests() {
    httpTesting.expectOne('/assets/data/ma-facilities.geojson').flush(MOCK_GEOJSON);
    httpTesting.expectOne('/assets/data/oh-facilities.geojson').flush({ type: 'FeatureCollection', features: [] });
    httpTesting.expectOne('/assets/data/il-facilities.geojson').flush({ type: 'FeatureCollection', features: [] });
  }

  it('should add two point layers (ADC + HH) and radius layers', async () => {
    const mockMap = createMockMap();
    const promise = service.addToMap(mockMap as any);
    flushFacilityRequests();
    await promise;

    expect(mockMap.addSource).toHaveBeenCalledWith(FACILITY_SOURCE_ID, expect.objectContaining({ type: 'geojson' }));
    expect(mockMap.addSource).toHaveBeenCalledWith(FACILITY_RADIUS_SOURCE_ID, expect.objectContaining({ type: 'geojson' }));

    // 4 layers: ADC points, HH points, radius fill, radius line
    expect(mockMap.addLayer).toHaveBeenCalledTimes(4);

    const layerIds = mockMap.addLayer.mock.calls.map((c: any[]) => c[0].id);
    expect(layerIds).toContain(FACILITY_ADC_LAYER_ID);
    expect(layerIds).toContain(FACILITY_HH_LAYER_ID);
    expect(layerIds).toContain(FACILITY_RADIUS_LAYER_ID);
    expect(layerIds).toContain(FACILITY_RADIUS_LINE_LAYER_ID);

    expect(service.isLoaded()).toBe(true);
  });

  it('stamps each loaded feature with its state code', async () => {
    const mockMap = createMockMap();
    const promise = service.addToMap(mockMap as any);
    flushFacilityRequests();
    await promise;

    const addSourceCall = (mockMap.addSource.mock.calls as any[][]).find((c) => c[0] === FACILITY_SOURCE_ID);
    const features = addSourceCall?.[1].data.features as { properties: { state?: string } }[];
    expect(features.length).toBeGreaterThan(0);
    expect(features.every((f) => f.properties.state === 'MA')).toBe(true);
    expect(MOCK_GEOJSON.features[0].properties).not.toHaveProperty('state');
  });

  it('FACILITY_POINTS_LAYER_ID is an alias for ADC layer', () => {
    expect(FACILITY_POINTS_LAYER_ID).toBe(FACILITY_ADC_LAYER_ID);
  });

  it('should not add layers twice', async () => {
    const mockMap = createMockMap();
    const promise = service.addToMap(mockMap as any);
    flushFacilityRequests();
    await promise;

    await service.addToMap(mockMap as any);
    expect(mockMap.addSource).toHaveBeenCalledTimes(2);
  });

  it('should register interaction handlers on both layers', async () => {
    const mockMap = createMockMap();
    const promise = service.addToMap(mockMap as any);
    flushFacilityRequests();
    await promise;

    for (const layerId of [FACILITY_ADC_LAYER_ID, FACILITY_HH_LAYER_ID]) {
      expect(mockMap.on).toHaveBeenCalledWith('mouseenter', layerId, expect.any(Function));
      expect(mockMap.on).toHaveBeenCalledWith('mouseleave', layerId, expect.any(Function));
      expect(mockMap.on).toHaveBeenCalledWith('click', layerId, expect.any(Function));
    }
  });

  it('should set selectedFacility on click', async () => {
    const mockMap = createMockMap();
    const facilityProps = MOCK_GEOJSON.features[0].properties;
    mockMap.queryRenderedFeatures.mockReturnValue([{ properties: facilityProps }]);

    const promise = service.addToMap(mockMap as any);
    flushFacilityRequests();
    await promise;

    expect(service.selectedFacility()).toBeNull();

    const clickHandler = mockMap._handlers[`click:${FACILITY_ADC_LAYER_ID}`][0];
    clickHandler({ point: { x: 100, y: 200 } });

    expect(service.selectedFacility()).toEqual(facilityProps);
  });

  it('should update radius source data when updateRadius called', async () => {
    const mockMap = createMockMap();
    const promise = service.addToMap(mockMap as any);
    flushFacilityRequests();
    await promise;

    service.updateRadius(10);

    const source = mockMap._sources[FACILITY_RADIUS_SOURCE_ID];
    expect(source.setData).toHaveBeenCalledTimes(1);
    const data = source.setData.mock.calls[0][0];
    expect(data.type).toBe('FeatureCollection');
    // Radius only built for adult-daycare features
    expect(data.features.length).toBe(1);
    expect(data.features[0].geometry.type).toBe('Polygon');
  });

  it('should clear radius source when updateRadius called with null', async () => {
    const mockMap = createMockMap();
    const promise = service.addToMap(mockMap as any);
    flushFacilityRequests();
    await promise;

    service.updateRadius(null);

    const source = mockMap._sources[FACILITY_RADIUS_SOURCE_ID];
    expect(source.setData).toHaveBeenCalledWith({ type: 'FeatureCollection', features: [] });
  });

  it('should not update radius if not loaded', () => {
    service.updateRadius(10);
  });

  it('should toggle ADC layer visibility', async () => {
    const mockMap = createMockMap();
    const promise = service.addToMap(mockMap as any);
    flushFacilityRequests();
    await promise;

    expect(service.adcVisible()).toBe(true);
    service.toggleAdcVisibility();
    expect(service.adcVisible()).toBe(false);
    expect(mockMap.setLayoutProperty).toHaveBeenCalledWith(FACILITY_ADC_LAYER_ID, 'visibility', 'none');

    service.toggleAdcVisibility();
    expect(service.adcVisible()).toBe(true);
    expect(mockMap.setLayoutProperty).toHaveBeenCalledWith(FACILITY_ADC_LAYER_ID, 'visibility', 'visible');
  });

  it('should toggle HH layer visibility', async () => {
    const mockMap = createMockMap();
    const promise = service.addToMap(mockMap as any);
    flushFacilityRequests();
    await promise;

    expect(service.hhVisible()).toBe(true);
    service.toggleHhVisibility();
    expect(service.hhVisible()).toBe(false);
    expect(mockMap.setLayoutProperty).toHaveBeenCalledWith(FACILITY_HH_LAYER_ID, 'visibility', 'none');
  });

  it('resetLoaded clears the loaded flag', async () => {
    const mockMap = createMockMap();
    const promise = service.addToMap(mockMap as any);
    flushFacilityRequests();
    await promise;
    expect(service.isLoaded()).toBe(true);
    service.resetLoaded();
    expect(service.isLoaded()).toBe(false);
  });

  it('clearSelection wipes the selectedFacility signal', async () => {
    const mockMap = createMockMap();
    const promise = service.addToMap(mockMap as any);
    flushFacilityRequests();
    await promise;
    service.selectedFacility.set(MOCK_GEOJSON.features[0].properties);
    service.clearSelection();
    expect(service.selectedFacility()).toBeNull();
  });

  it('mouseenter and mouseleave handlers toggle the canvas cursor', async () => {
    const mockMap = createMockMap();
    const promise = service.addToMap(mockMap as any);
    flushFacilityRequests();
    await promise;

    const canvasStyle = { cursor: '' };
    mockMap.getCanvas.mockReturnValue({ style: canvasStyle });

    const enter = mockMap._handlers[`mouseenter:${FACILITY_ADC_LAYER_ID}`][0];
    const leave = mockMap._handlers[`mouseleave:${FACILITY_ADC_LAYER_ID}`][0];
    enter();
    expect(canvasStyle.cursor).toBe('pointer');
    leave();
    expect(canvasStyle.cursor).toBe('');
  });

  it('loadState is a no-op for states without published artifacts', async () => {
    await service.loadState('fl');
    httpTesting.expectNone((req) => req.url.endsWith('fl-facilities.geojson'));
  });

  it('loadState after addToMap reuses the bootstrap cache and refreshes the source via setData', async () => {
    const mockMap = createMockMap();
    const promise = service.addToMap(mockMap as any);
    flushFacilityRequests();
    await promise;

    await service.loadState('ma');
    httpTesting.expectNone('/assets/data/ma-facilities.geojson');

    const source = mockMap._sources[FACILITY_SOURCE_ID];
    expect(source.setData).toHaveBeenCalled();
  });
});

describe('buildRadiusGeoJson', () => {
  it('should create circle polygons only for adult-daycare facilities', () => {
    const result = buildRadiusGeoJson(MOCK_GEOJSON, 5);
    expect(result.type).toBe('FeatureCollection');
    // Only the ADC facility, not the HH one
    expect(result.features.length).toBe(1);
    expect(result.features[0].geometry.type).toBe('Polygon');
    expect(result.features[0].properties?.['name']).toBe('Test ADC');
  });
});
