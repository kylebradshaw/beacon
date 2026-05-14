import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import type { FeatureCollection, Point } from 'geojson';
import {
  PhysicianLayerService,
  RADIUS_TOLERANCE_MILES,
  haversineMiles,
  type PhysicianFeatureProperties,
} from './physician-layer.service';

function makeFeature(
  npi: string,
  lat: number,
  lng: number,
  overrides: Partial<PhysicianFeatureProperties> = {},
) {
  const base: PhysicianFeatureProperties = {
    npi,
    name: `Dr ${npi}`,
    taxonomy: '207QG0300X',
    practiceName: null,
    practiceAddress: '1 Main St, Anywhere',
    medicareBenes: 100,
    medicareSuppressed: false,
    graduationYear: 2000,
    cmsDataYear: 2024,
  };
  return {
    type: 'Feature' as const,
    properties: { ...base, ...overrides },
    geometry: { type: 'Point' as const, coordinates: [lng, lat] as [number, number] },
  };
}

// Hand-crafted MA fixture — centroid at (42.36, -71.06).
// Features placed by latitude shift only (1 deg lat ≈ 69 mi).
const CENTROID = { lat: 42.36, lng: -71.06 };

const MA_PHYSICIANS: FeatureCollection<Point, PhysicianFeatureProperties> = {
  type: 'FeatureCollection',
  features: [
    makeFeature('1000000001', 42.36, -71.06), // 0 mi (right at centroid)
    makeFeature('1000000002', 42.3745, -71.06), // ~1.0 mi N
    makeFeature('1000000003', 42.4035, -71.06, {
      medicareBenes: null,
      medicareSuppressed: true,
    }), // ~3.0 mi N, suppressed
    makeFeature('1000000004', 42.4325, -71.06), // ~5.0 mi N (radius edge)
    makeFeature('1000000005', 42.50, -71.06), // ~9.7 mi N (outside 5)
  ],
};

const TN_PHYSICIANS: FeatureCollection<Point, PhysicianFeatureProperties> = {
  type: 'FeatureCollection',
  features: [
    makeFeature('2000000001', 35.24, -85.84),
  ],
};

const OH_PHYSICIANS: FeatureCollection<Point, PhysicianFeatureProperties> = {
  type: 'FeatureCollection',
  features: [],
};

function flushRequests(httpTesting: HttpTestingController) {
  httpTesting.expectOne('/assets/data/ma-physicians.geojson').flush(MA_PHYSICIANS);
  httpTesting.expectOne('/assets/data/oh-physicians.geojson').flush(OH_PHYSICIANS);
  httpTesting.expectOne('/assets/data/tn-physicians.geojson').flush(TN_PHYSICIANS);
}

describe('PhysicianLayerService', () => {
  let service: PhysicianLayerService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PhysicianLayerService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('is created with loaded() === false', () => {
    expect(service).toBeTruthy();
    expect(service.loaded()).toBe(false);
  });

  it('load() fetches both state GeoJSONs in parallel and sets loaded() true', async () => {
    const promise = service.load();
    flushRequests(httpTesting);
    await promise;

    expect(service.loaded()).toBe(true);
  });

  it('load() is idempotent — no extra HTTP after first call', async () => {
    const p1 = service.load();
    flushRequests(httpTesting);
    await p1;

    await service.load(); // No flush — would throw on unexpected request

    expect(service.loaded()).toBe(true);
  });

  it('findWithinRadius returns [] before load completes', () => {
    expect(service.findWithinRadius(CENTROID, 5)).toEqual([]);
  });

  it('findWithinRadius returns [] when no features lie within radius', async () => {
    const promise = service.load();
    flushRequests(httpTesting);
    await promise;

    // Far-away centroid (mid-Atlantic) should yield zero matches.
    const result = service.findWithinRadius({ lat: 30, lng: -50 }, 5);
    expect(result).toEqual([]);
  });

  it('findWithinRadius returns features within radius with distanceMiles attached', async () => {
    const promise = service.load();
    flushRequests(httpTesting);
    await promise;

    const result = service.findWithinRadius(CENTROID, 5);

    // Features 1, 2, 3, 4 are within 5 mi; feature 5 (~9.7 mi N) is not.
    // TN feature is ~1000 mi away.
    expect(result).toHaveLength(4);
    for (const r of result) {
      expect(r.properties.distanceMiles).toBeGreaterThanOrEqual(0);
      expect(r.properties.distanceMiles).toBeLessThanOrEqual(5 + RADIUS_TOLERANCE_MILES);
    }
  });

  it('findWithinRadius orders results by ascending distance', async () => {
    const promise = service.load();
    flushRequests(httpTesting);
    await promise;

    const result = service.findWithinRadius(CENTROID, 10);

    const npis = result.map((r) => r.properties.npi);
    // Expected order by distance: 1 (0 mi), 2 (1 mi), 3 (3 mi), 4 (5 mi), 5 (9.7 mi)
    expect(npis).toEqual([
      '1000000001',
      '1000000002',
      '1000000003',
      '1000000004',
      '1000000005',
    ]);

    // Distances strictly non-decreasing.
    for (let i = 1; i < result.length; i++) {
      expect(result[i].properties.distanceMiles).toBeGreaterThanOrEqual(
        result[i - 1].properties.distanceMiles,
      );
    }
  });

  it('findWithinRadius includes rows whose Medicare bene count is suppressed', async () => {
    const promise = service.load();
    flushRequests(httpTesting);
    await promise;

    const result = service.findWithinRadius(CENTROID, 5);

    const suppressed = result.find((r) => r.properties.npi === '1000000003');
    expect(suppressed).toBeDefined();
    expect(suppressed!.properties.medicareBenes).toBeNull();
    expect(suppressed!.properties.medicareSuppressed).toBe(true);
  });

  it('findWithinRadius edge match: feature at radius distance is included within ±0.01 mi tolerance', async () => {
    const promise = service.load();
    flushRequests(httpTesting);
    await promise;

    // Feature 4 sits at ~5.001 mi from centroid; querying 5 mi should still include it.
    const result = service.findWithinRadius(CENTROID, 5);
    const edge = result.find((r) => r.properties.npi === '1000000004');
    expect(edge).toBeDefined();
    expect(edge!.properties.distanceMiles).toBeCloseTo(5, 1);
  });

  it('loadState is a no-op for states without published artifacts', async () => {
    await service.loadState('fl');
    httpTesting.expectNone((req) => req.url.endsWith('fl-physicians.geojson'));
  });

  it('loadState after bootstrap load() does not re-fetch already-loaded states', async () => {
    const promise = service.load();
    flushRequests(httpTesting);
    await promise;

    await service.loadState('ma');
    await service.loadState('oh');
    await service.loadState('tn');
    // No flush — would throw on unexpected request
  });
});

describe('haversineMiles', () => {
  it('returns 0 for identical points', () => {
    expect(haversineMiles(42.36, -71.06, 42.36, -71.06)).toBeCloseTo(0, 5);
  });

  it('matches known reference distance (Boston ↔ NYC ≈ 190 mi)', () => {
    // Boston (42.36, -71.06) to NYC (40.71, -74.01)
    const d = haversineMiles(42.36, -71.06, 40.71, -74.01);
    expect(d).toBeGreaterThan(180);
    expect(d).toBeLessThan(200);
  });

  it('1° latitude ≈ 69 miles', () => {
    const d = haversineMiles(42.36, -71.06, 43.36, -71.06);
    expect(d).toBeCloseTo(69.05, 0);
  });
});
