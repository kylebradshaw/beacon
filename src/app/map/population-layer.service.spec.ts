import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  PopulationLayerService,
  SOURCE_ID,
  FILL_LAYER_ID,
  LINE_LAYER_ID,
  HIGHLIGHT_LAYER_ID,
  buildFillColor,
  buildIncomeOpacity,
} from './population-layer.service';

function createMockMap() {
  const handlers: Record<string, Function[]> = {};
  return {
    addSource: vi.fn(),
    addLayer: vi.fn(),
    setPaintProperty: vi.fn(),
    setFilter: vi.fn(),
    queryRenderedFeatures: vi.fn().mockReturnValue([]),
    getCanvas: vi.fn().mockReturnValue({ style: {} }),
    on: vi.fn((event: string, layerOrHandler: string | Function, handler?: Function) => {
      const key = handler ? `${event}:${layerOrHandler}` : event;
      const fn = handler ?? (layerOrHandler as Function);
      (handlers[key] ??= []).push(fn);
    }),
    _handlers: handlers,
  };
}

describe('PopulationLayerService', () => {
  let service: PopulationLayerService;
  let httpTesting: HttpTestingController;

  const MOCK_GEOJSON = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { geoid: '25001010100', name: 'Census Tract 101', age_pop65plus: 500, income_median: 72000, totalPop: 2890 },
        geometry: {
          type: 'Polygon',
          coordinates: [[[-71, 42], [-70.99, 42], [-70.99, 42.01], [-71, 42.01], [-71, 42]]],
        },
      },
    ],
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PopulationLayerService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
    expect(service.isLoaded()).toBe(false);
  });

  it('should fetch GeoJSON and add source + layers to map', async () => {
    const mockMap = createMockMap();

    const promise = service.addToMap(mockMap as any);

    const req = httpTesting.expectOne('/assets/data/ma-tracts.geojson');
    expect(req.request.method).toBe('GET');
    req.flush(MOCK_GEOJSON);

    await promise;

    expect(mockMap.addSource).toHaveBeenCalledWith(SOURCE_ID, {
      type: 'geojson',
      data: MOCK_GEOJSON,
    });

    expect(mockMap.addLayer).toHaveBeenCalledTimes(3);

    const fillCall = mockMap.addLayer.mock.calls[0][0];
    expect(fillCall.id).toBe(FILL_LAYER_ID);
    expect(fillCall.type).toBe('fill');
    expect(fillCall.source).toBe(SOURCE_ID);

    const lineCall = mockMap.addLayer.mock.calls[1][0];
    expect(lineCall.id).toBe(LINE_LAYER_ID);
    expect(lineCall.type).toBe('line');

    const highlightCall = mockMap.addLayer.mock.calls[2][0];
    expect(highlightCall.id).toBe(HIGHLIGHT_LAYER_ID);
    expect(highlightCall.type).toBe('line');

    expect(service.isLoaded()).toBe(true);
  });

  it('should not add layers twice', async () => {
    const mockMap = createMockMap();

    const promise1 = service.addToMap(mockMap as any);
    httpTesting.expectOne('/assets/data/ma-tracts.geojson').flush(MOCK_GEOJSON);
    await promise1;

    await service.addToMap(mockMap as any);

    expect(mockMap.addSource).toHaveBeenCalledTimes(1);
  });

  it('should update fill-color on updateChoropleth', async () => {
    const mockMap = createMockMap();

    const promise = service.addToMap(mockMap as any);
    httpTesting.expectOne('/assets/data/ma-tracts.geojson').flush(MOCK_GEOJSON);
    await promise;

    service.updateChoropleth('language_vietnamese', null);

    expect(mockMap.setPaintProperty).toHaveBeenCalledWith(
      FILL_LAYER_ID,
      'fill-color',
      buildFillColor('language_vietnamese'),
    );
    expect(mockMap.setPaintProperty).toHaveBeenCalledWith(FILL_LAYER_ID, 'fill-opacity', 0.7);
  });

  it('should set income opacity filter on updateChoropleth', async () => {
    const mockMap = createMockMap();

    const promise = service.addToMap(mockMap as any);
    httpTesting.expectOne('/assets/data/ma-tracts.geojson').flush(MOCK_GEOJSON);
    await promise;

    service.updateChoropleth('age_pop65plus', [53_401, 75_650]);

    expect(mockMap.setPaintProperty).toHaveBeenCalledWith(
      FILL_LAYER_ID,
      'fill-opacity',
      buildIncomeOpacity(53_401, 75_650),
    );
  });

  it('should not update if not loaded', () => {
    service.updateChoropleth('age_pop75plus', null);
  });

  it('should register interaction handlers on addToMap', async () => {
    const mockMap = createMockMap();

    const promise = service.addToMap(mockMap as any);
    httpTesting.expectOne('/assets/data/ma-tracts.geojson').flush(MOCK_GEOJSON);
    await promise;

    expect(mockMap.on).toHaveBeenCalledWith('mousemove', FILL_LAYER_ID, expect.any(Function));
    expect(mockMap.on).toHaveBeenCalledWith('mouseleave', FILL_LAYER_ID, expect.any(Function));
    expect(mockMap.on).toHaveBeenCalledWith('click', FILL_LAYER_ID, expect.any(Function));
    expect(mockMap.on).toHaveBeenCalledWith('click', expect.any(Function));
  });

  it('should set selectedTract on click', async () => {
    const mockMap = createMockMap();
    const tractProps = MOCK_GEOJSON.features[0].properties;
    mockMap.queryRenderedFeatures.mockReturnValue([{ properties: tractProps }]);

    const promise = service.addToMap(mockMap as any);
    httpTesting.expectOne('/assets/data/ma-tracts.geojson').flush(MOCK_GEOJSON);
    await promise;

    expect(service.selectedTract()).toBeNull();

    const clickHandler = mockMap._handlers[`click:${FILL_LAYER_ID}`][0];
    clickHandler({ point: { x: 100, y: 200 } });

    expect(service.selectedTract()).toEqual(tractProps);
  });

  it('should clear selectedTract on click outside tracts', async () => {
    const mockMap = createMockMap();
    const tractProps = MOCK_GEOJSON.features[0].properties;

    const promise = service.addToMap(mockMap as any);
    httpTesting.expectOne('/assets/data/ma-tracts.geojson').flush(MOCK_GEOJSON);
    await promise;

    mockMap.queryRenderedFeatures.mockReturnValue([{ properties: tractProps }]);
    const clickLayerHandler = mockMap._handlers[`click:${FILL_LAYER_ID}`][0];
    clickLayerHandler({ point: { x: 100, y: 200 } });
    expect(service.selectedTract()).toBeTruthy();

    mockMap.queryRenderedFeatures.mockReturnValue([]);
    const clickMapHandler = mockMap._handlers['click'][0];
    clickMapHandler({ point: { x: 300, y: 400 } });
    expect(service.selectedTract()).toBeNull();
  });

  it('should update highlight filter on hover', async () => {
    const mockMap = createMockMap();
    mockMap.queryRenderedFeatures.mockReturnValue([
      { properties: { geoid: '25001010100' } },
    ]);

    const promise = service.addToMap(mockMap as any);
    httpTesting.expectOne('/assets/data/ma-tracts.geojson').flush(MOCK_GEOJSON);
    await promise;

    const moveHandler = mockMap._handlers[`mousemove:${FILL_LAYER_ID}`][0];
    moveHandler({ point: { x: 100, y: 200 } });

    expect(mockMap.setFilter).toHaveBeenCalledWith(
      HIGHLIGHT_LAYER_ID,
      ['==', ['get', 'geoid'], '25001010100'],
    );
  });

  it('should clear highlight on mouseleave', async () => {
    const mockMap = createMockMap();

    const promise = service.addToMap(mockMap as any);
    httpTesting.expectOne('/assets/data/ma-tracts.geojson').flush(MOCK_GEOJSON);
    await promise;

    const leaveHandler = mockMap._handlers[`mouseleave:${FILL_LAYER_ID}`][0];
    leaveHandler();

    expect(mockMap.setFilter).toHaveBeenCalledWith(
      HIGHLIGHT_LAYER_ID,
      ['==', ['get', 'geoid'], ''],
    );
  });
});
