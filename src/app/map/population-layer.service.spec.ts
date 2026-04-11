import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  PopulationLayerService,
  SOURCE_ID,
  FILL_LAYER_ID,
  LINE_LAYER_ID,
  buildFillColor,
  buildIncomeOpacity,
} from './population-layer.service';

describe('PopulationLayerService', () => {
  let service: PopulationLayerService;
  let httpTesting: HttpTestingController;

  const MOCK_GEOJSON = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { geoid: '25001010100', age_pop65plus: 500, income_median: 72000 },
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
    const mockMap = {
      addSource: vi.fn(),
      addLayer: vi.fn(),
      setPaintProperty: vi.fn(),
    };

    const promise = service.addToMap(mockMap as any);

    const req = httpTesting.expectOne('/assets/data/ma-tracts.geojson');
    expect(req.request.method).toBe('GET');
    req.flush(MOCK_GEOJSON);

    await promise;

    expect(mockMap.addSource).toHaveBeenCalledWith(SOURCE_ID, {
      type: 'geojson',
      data: MOCK_GEOJSON,
    });

    expect(mockMap.addLayer).toHaveBeenCalledTimes(2);

    const fillCall = mockMap.addLayer.mock.calls[0][0];
    expect(fillCall.id).toBe(FILL_LAYER_ID);
    expect(fillCall.type).toBe('fill');
    expect(fillCall.source).toBe(SOURCE_ID);

    const lineCall = mockMap.addLayer.mock.calls[1][0];
    expect(lineCall.id).toBe(LINE_LAYER_ID);
    expect(lineCall.type).toBe('line');

    expect(service.isLoaded()).toBe(true);
  });

  it('should not add layers twice', async () => {
    const mockMap = {
      addSource: vi.fn(),
      addLayer: vi.fn(),
      setPaintProperty: vi.fn(),
    };

    const promise1 = service.addToMap(mockMap as any);
    httpTesting.expectOne('/assets/data/ma-tracts.geojson').flush(MOCK_GEOJSON);
    await promise1;

    await service.addToMap(mockMap as any);

    expect(mockMap.addSource).toHaveBeenCalledTimes(1);
  });

  it('should update fill-color on updateChoropleth', async () => {
    const mockMap = {
      addSource: vi.fn(),
      addLayer: vi.fn(),
      setPaintProperty: vi.fn(),
    };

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
    const mockMap = {
      addSource: vi.fn(),
      addLayer: vi.fn(),
      setPaintProperty: vi.fn(),
    };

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
    // no error thrown, no map calls made
  });
});
