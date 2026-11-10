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
  buildHomecareFillColor,
  buildHomecareOpacity,
  buildIncomeOpacity,
  MISSING_FILL_COLOR,
  MISSING_FILL_OPACITY,
  ELIGIBLE_COLOR_RAMP,
  RECEIVING_COLOR_RAMP,
  GAP_COLOR_RAMP,
  COLOR_RAMP,
} from './population-layer.service';

function createMockMap() {
  const handlers: Record<string, Function[]> = {};
  const sources: Record<string, { setData: ReturnType<typeof vi.fn> }> = {};
  return {
    addSource: vi.fn((id: string) => {
      sources[id] = { setData: vi.fn() };
    }),
    addLayer: vi.fn(),
    setPaintProperty: vi.fn(),
    setFilter: vi.fn(),
    queryRenderedFeatures: vi.fn().mockReturnValue([]),
    getCanvas: vi.fn().mockReturnValue({ style: {} }),
    getSource: vi.fn((id: string) => sources[id]),
    getStyle: vi.fn().mockReturnValue({
      layers: [
        { id: 'background', type: 'background' },
        { id: 'water', type: 'fill' },
        { id: 'water-shadow', type: 'fill' },
      ],
    }),
    on: vi.fn((event: string, layerOrHandler: string | Function, handler?: Function) => {
      const key = handler ? `${event}:${layerOrHandler}` : event;
      const fn = handler ?? (layerOrHandler as Function);
      (handlers[key] ??= []).push(fn);
    }),
    _handlers: handlers,
    _sources: sources,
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

  function flushTractRequests() {
    httpTesting.expectOne('/assets/data/ma-tracts.geojson').flush(MOCK_GEOJSON);
    httpTesting.expectOne('/assets/data/oh-tracts.geojson').flush({ type: 'FeatureCollection', features: [] });
    httpTesting.expectOne('/assets/data/il-tracts.geojson').flush({ type: 'FeatureCollection', features: [] });
  }

  it('should fetch GeoJSON and add source + layers to map', async () => {
    const mockMap = createMockMap();

    const promise = service.addToMap(mockMap as any);

    flushTractRequests();

    await promise;

    expect(mockMap.addSource).toHaveBeenCalledWith(SOURCE_ID, expect.objectContaining({
      type: 'geojson',
    }));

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

    // All tract layers should be inserted below the water layer
    for (const call of mockMap.addLayer.mock.calls) {
      expect(call[1]).toBe('water');
    }

    expect(service.isLoaded()).toBe(true);
  });

  it('should not add layers twice', async () => {
    const mockMap = createMockMap();

    const promise1 = service.addToMap(mockMap as any);
    flushTractRequests();
    await promise1;

    await service.addToMap(mockMap as any);

    expect(mockMap.addSource).toHaveBeenCalledTimes(1);
  });

  it('should update fill-color on updateChoropleth', async () => {
    const mockMap = createMockMap();

    const promise = service.addToMap(mockMap as any);
    flushTractRequests();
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
    flushTractRequests();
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
    flushTractRequests();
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
    flushTractRequests();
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
    flushTractRequests();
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
    flushTractRequests();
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
    flushTractRequests();
    await promise;

    const leaveHandler = mockMap._handlers[`mouseleave:${FILL_LAYER_ID}`][0];
    leaveHandler();

    expect(mockMap.setFilter).toHaveBeenCalledWith(
      HIGHLIGHT_LAYER_ID,
      ['==', ['get', 'geoid'], ''],
    );
  });

  // Homecare mode tests
  it('should use homecare fill color in homecare mode', async () => {
    const mockMap = createMockMap();
    const promise = service.addToMap(mockMap as any);
    flushTractRequests();
    await promise;

    service.updateChoropleth('homecareGap', null, 0.7, 'homecareGap');

    expect(mockMap.setPaintProperty).toHaveBeenCalledWith(
      FILL_LAYER_ID,
      'fill-color',
      buildHomecareFillColor('homecareGap'),
    );
  });

  it('should use homecare opacity with null handling in homecare mode', async () => {
    const mockMap = createMockMap();
    const promise = service.addToMap(mockMap as any);
    flushTractRequests();
    await promise;

    service.updateChoropleth('homecareEligible', null, 0.7, 'homecareEligible');

    expect(mockMap.setPaintProperty).toHaveBeenCalledWith(
      FILL_LAYER_ID,
      'fill-opacity',
      buildHomecareOpacity('homecareEligible', 0.7),
    );
  });

  it('should ignore income range in homecare mode', async () => {
    const mockMap = createMockMap();
    const promise = service.addToMap(mockMap as any);
    flushTractRequests();
    await promise;

    service.updateChoropleth('homecareGap', [53_401, 75_650], 0.7, 'homecareGap');

    // Should use homecare opacity, not income opacity
    expect(mockMap.setPaintProperty).toHaveBeenCalledWith(
      FILL_LAYER_ID,
      'fill-opacity',
      buildHomecareOpacity('homecareGap', 0.7),
    );
  });

  it('should use population fill color in population mode', async () => {
    const mockMap = createMockMap();
    const promise = service.addToMap(mockMap as any);
    flushTractRequests();
    await promise;

    service.updateChoropleth('age_pop65plus', null, 0.7, 'population');

    expect(mockMap.setPaintProperty).toHaveBeenCalledWith(
      FILL_LAYER_ID,
      'fill-color',
      buildFillColor('age_pop65plus'),
    );
  });

  // Pure function tests
  it('buildHomecareFillColor returns case expression with null handling', () => {
    const expr = buildHomecareFillColor('homecareGap');
    expect(expr[0]).toBe('case');
    // First condition checks for null
    expect(expr[1]).toEqual(['==', ['get', 'homecareGap'], null]);
    // Null case returns missing fill color
    expect(expr[2]).toBe(MISSING_FILL_COLOR);
  });

  it('buildHomecareFillColor fallback is a nested interpolate expression, not flattened', () => {
    const expr = buildHomecareFillColor('homecareGap') as unknown[];
    // expr = ['case', condition, nullColor, fallbackExpr]
    // fallback (expr[3]) must be a single nested array ['interpolate', ...], NOT a spread
    expect(expr).toHaveLength(4);
    const fallback = expr[3] as unknown[];
    expect(Array.isArray(fallback)).toBe(true);
    expect(fallback[0]).toBe('interpolate');
    expect(fallback[1]).toEqual(['linear']);
    expect(fallback[2]).toEqual(['get', 'homecareGap']);
  });

  it('each homecare mode uses a distinct color ramp', () => {
    const eligible = buildHomecareFillColor('homecareEligible') as unknown[];
    const receiving = buildHomecareFillColor('homecareReceiving') as unknown[];
    const gap = buildHomecareFillColor('homecareGap') as unknown[];

    // Extract the color stops from each interpolate fallback
    const eligibleStops = (eligible[3] as unknown[]).slice(3);
    const receivingStops = (receiving[3] as unknown[]).slice(3);
    const gapStops = (gap[3] as unknown[]).slice(3);

    // Color stops must differ between modes
    expect(eligibleStops).not.toEqual(receivingStops);
    expect(receivingStops).not.toEqual(gapStops);
    expect(eligibleStops).not.toEqual(gapStops);
  });

  it('each homecare ramp has distinct colors from population ramp', () => {
    const popColors = COLOR_RAMP.map(([, c]) => c);
    const eligibleColors = ELIGIBLE_COLOR_RAMP.map(([, c]) => c);
    const receivingColors = RECEIVING_COLOR_RAMP.map(([, c]) => c);
    const gapColors = GAP_COLOR_RAMP.map(([, c]) => c);

    expect(eligibleColors).not.toEqual(popColors);
    expect(receivingColors).not.toEqual(popColors);
    expect(gapColors).not.toEqual(popColors);
  });

  it('population buildFillColor returns interpolate expression (no case wrapper)', () => {
    const expr = buildFillColor('age_pop65plus') as unknown[];
    expect(expr[0]).toBe('interpolate');
    expect(expr[1]).toEqual(['linear']);
    expect(expr[2]).toEqual(['get', 'age_pop65plus']);
  });

  it('switching modes produces different setPaintProperty calls', async () => {
    const mockMap = createMockMap();
    const promise = service.addToMap(mockMap as any);
    flushTractRequests();
    await promise;

    // Population mode
    service.updateChoropleth('age_pop65plus', null, 0.7, 'population');
    const popCall = mockMap.setPaintProperty.mock.calls.find(
      (c: unknown[]) => c[1] === 'fill-color',
    );
    const popExpr = popCall![2] as unknown[];

    mockMap.setPaintProperty.mockClear();

    // HC Eligible mode
    service.updateChoropleth('homecareEligible', null, 0.7, 'homecareEligible');
    const eligibleCall = mockMap.setPaintProperty.mock.calls.find(
      (c: unknown[]) => c[1] === 'fill-color',
    );
    const eligibleExpr = eligibleCall![2] as unknown[];

    // The expressions must be structurally different
    expect(popExpr).not.toEqual(eligibleExpr);
    // Population is a plain interpolate, homecare is a case wrapping interpolate
    expect(popExpr[0]).toBe('interpolate');
    expect(eligibleExpr[0]).toBe('case');
  });

  it('buildHomecareOpacity returns case expression with null handling', () => {
    const expr = buildHomecareOpacity('homecareGap', 0.7);
    expect(expr[0]).toBe('case');
    expect(expr[1]).toEqual(['==', ['get', 'homecareGap'], null]);
    expect(expr[2]).toBe(MISSING_FILL_OPACITY);
    expect(expr[3]).toBe(0.7);
  });

  it('resetLoaded clears the loaded flag', async () => {
    const mockMap = createMockMap();
    const promise = service.addToMap(mockMap as any);
    flushTractRequests();
    await promise;
    expect(service.isLoaded()).toBe(true);
    service.resetLoaded();
    expect(service.isLoaded()).toBe(false);
  });

  it('click on a feature with geometry computes a centroid', async () => {
    const mockMap = createMockMap();
    const tractFeature = MOCK_GEOJSON.features[0];
    mockMap.queryRenderedFeatures.mockReturnValue([tractFeature]);

    const promise = service.addToMap(mockMap as any);
    flushTractRequests();
    await promise;

    const clickHandler = mockMap._handlers[`click:${FILL_LAYER_ID}`][0];
    clickHandler({ point: { x: 0, y: 0 } });
    expect(service.selectedTractCentroid()).not.toBeNull();
  });

  it('clearSelection wipes the selectedTract and centroid signals', () => {
    service.selectedTract.set({ geoid: '25001010100' } as any);
    service.selectedTractCentroid.set({ lat: 42.36, lng: -71.06 });
    service.clearSelection();
    expect(service.selectedTract()).toBeNull();
    expect(service.selectedTractCentroid()).toBeNull();
  });

  it('loadState is a no-op for states without published artifacts', async () => {
    await service.loadState('fl');
    httpTesting.expectNone((req) => req.url.endsWith('fl-tracts.geojson'));
  });

  it('loadState after addToMap reuses the bootstrap cache and refreshes the source via setData', async () => {
    const mockMap = createMockMap();
    const promise = service.addToMap(mockMap as any);
    flushTractRequests();
    await promise;

    await service.loadState('ma');
    httpTesting.expectNone('/assets/data/ma-tracts.geojson');

    const source = mockMap._sources[SOURCE_ID];
    expect(source.setData).toHaveBeenCalled();
  });
});
