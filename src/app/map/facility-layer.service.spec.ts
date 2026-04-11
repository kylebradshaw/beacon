import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  FacilityLayerService,
  FACILITY_SOURCE_ID,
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
    _handlers: handlers,
    _sources: sources,
  };
}

const MOCK_GEOJSON: FeatureCollection<Point, FacilityProperties> = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: {
        name: 'Test Facility',
        address: '123 Main St',
        city: 'Boston',
        zip: '02101',
        capacity: 40,
        pop65plus_5mi: 10000,
        pop65plus_10mi: 30000,
        pop65plus_15mi: 60000,
      },
      geometry: { type: 'Point', coordinates: [-71.06, 42.36] },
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

  it('should fetch GeoJSON and add sources + layers to map', async () => {
    const mockMap = createMockMap();
    const promise = service.addToMap(mockMap as any);

    httpTesting.expectOne('/assets/data/ma-facilities.geojson').flush(MOCK_GEOJSON);
    await promise;

    expect(mockMap.addSource).toHaveBeenCalledWith(FACILITY_SOURCE_ID, {
      type: 'geojson',
      data: MOCK_GEOJSON,
    });
    expect(mockMap.addSource).toHaveBeenCalledWith(FACILITY_RADIUS_SOURCE_ID, {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
    });

    expect(mockMap.addLayer).toHaveBeenCalledTimes(3);

    const pointsCall = mockMap.addLayer.mock.calls[0][0];
    expect(pointsCall.id).toBe(FACILITY_POINTS_LAYER_ID);
    expect(pointsCall.type).toBe('circle');

    const radiusFillCall = mockMap.addLayer.mock.calls[1][0];
    expect(radiusFillCall.id).toBe(FACILITY_RADIUS_LAYER_ID);
    expect(radiusFillCall.type).toBe('fill');

    const radiusLineCall = mockMap.addLayer.mock.calls[2][0];
    expect(radiusLineCall.id).toBe(FACILITY_RADIUS_LINE_LAYER_ID);
    expect(radiusLineCall.type).toBe('line');

    expect(service.isLoaded()).toBe(true);
  });

  it('should not add layers twice', async () => {
    const mockMap = createMockMap();
    const promise = service.addToMap(mockMap as any);
    httpTesting.expectOne('/assets/data/ma-facilities.geojson').flush(MOCK_GEOJSON);
    await promise;

    await service.addToMap(mockMap as any);
    expect(mockMap.addSource).toHaveBeenCalledTimes(2);
  });

  it('should register interaction handlers', async () => {
    const mockMap = createMockMap();
    const promise = service.addToMap(mockMap as any);
    httpTesting.expectOne('/assets/data/ma-facilities.geojson').flush(MOCK_GEOJSON);
    await promise;

    expect(mockMap.on).toHaveBeenCalledWith('mouseenter', FACILITY_POINTS_LAYER_ID, expect.any(Function));
    expect(mockMap.on).toHaveBeenCalledWith('mouseleave', FACILITY_POINTS_LAYER_ID, expect.any(Function));
    expect(mockMap.on).toHaveBeenCalledWith('click', FACILITY_POINTS_LAYER_ID, expect.any(Function));
  });

  it('should set selectedFacility on click', async () => {
    const mockMap = createMockMap();
    const facilityProps = MOCK_GEOJSON.features[0].properties;
    mockMap.queryRenderedFeatures.mockReturnValue([{ properties: facilityProps }]);

    const promise = service.addToMap(mockMap as any);
    httpTesting.expectOne('/assets/data/ma-facilities.geojson').flush(MOCK_GEOJSON);
    await promise;

    expect(service.selectedFacility()).toBeNull();

    const clickHandler = mockMap._handlers[`click:${FACILITY_POINTS_LAYER_ID}`][0];
    clickHandler({ point: { x: 100, y: 200 } });

    expect(service.selectedFacility()).toEqual(facilityProps);
  });

  it('should update radius source data when updateRadius called', async () => {
    const mockMap = createMockMap();
    const promise = service.addToMap(mockMap as any);
    httpTesting.expectOne('/assets/data/ma-facilities.geojson').flush(MOCK_GEOJSON);
    await promise;

    service.updateRadius(10);

    const source = mockMap._sources[FACILITY_RADIUS_SOURCE_ID];
    expect(source.setData).toHaveBeenCalledTimes(1);
    const data = source.setData.mock.calls[0][0];
    expect(data.type).toBe('FeatureCollection');
    expect(data.features.length).toBe(1);
    expect(data.features[0].geometry.type).toBe('Polygon');
  });

  it('should clear radius source when updateRadius called with null', async () => {
    const mockMap = createMockMap();
    const promise = service.addToMap(mockMap as any);
    httpTesting.expectOne('/assets/data/ma-facilities.geojson').flush(MOCK_GEOJSON);
    await promise;

    service.updateRadius(null);

    const source = mockMap._sources[FACILITY_RADIUS_SOURCE_ID];
    expect(source.setData).toHaveBeenCalledWith({ type: 'FeatureCollection', features: [] });
  });

  it('should not update radius if not loaded', () => {
    service.updateRadius(10);
  });
});

describe('buildRadiusGeoJson', () => {
  it('should create circle polygons for each facility', () => {
    const result = buildRadiusGeoJson(MOCK_GEOJSON, 5);
    expect(result.type).toBe('FeatureCollection');
    expect(result.features.length).toBe(1);
    expect(result.features[0].geometry.type).toBe('Polygon');
    expect(result.features[0].properties?.['name']).toBe('Test Facility');
  });
});
