import { describe, it, expect } from 'vitest';
import {
  haversineMiles,
  matchPhysiciansWithinRadius,
  type PhysicianFeature,
  type PhysicianFeatureProperties,
} from './physician-layer.service';

function makeFeature(
  npi: string,
  lat: number,
  lng: number,
  overrides: Partial<PhysicianFeatureProperties> = {},
): PhysicianFeature {
  const base: PhysicianFeatureProperties = {
    npi,
    name: `Dr ${npi}`,
    taxonomy: '207QG0300X',
    practiceName: null,
    practiceAddress: '1 Main St, Anywhere',
    medicareBenes: 100,
    medicareSuppressed: false,
    acceptingNewMedicare: true,
    graduationYear: 2000,
    cmsDataYear: 2024,
  };
  return {
    type: 'Feature',
    properties: { ...base, ...overrides },
    geometry: { type: 'Point', coordinates: [lng, lat] },
  };
}

// Centroid at (42.36, -71.06) — mid-Boston.
// Features placed by latitude shift only (1° lat ≈ 69.05 mi).
const CENTROID = { lat: 42.36, lng: -71.06 };

const FIXTURE: PhysicianFeature[] = [
  makeFeature('1000000001', 42.36, -71.06), // 0 mi
  makeFeature('1000000002', 42.3745, -71.06), // ~1.0 mi N
  makeFeature('1000000003', 42.4035, -71.06, {
    medicareBenes: null,
    medicareSuppressed: true,
  }), // ~3.0 mi N — suppressed bene row
  makeFeature('1000000004', 42.4325, -71.06), // ~5.008 mi N — radius edge
  makeFeature('1000000005', 42.50, -71.06), // ~9.7 mi N — outside 5
  // TN feature ≈ 1000 mi away (multi-state load simulation).
  makeFeature('2000000001', 35.24, -85.84),
];

describe('haversineMiles', () => {
  it('returns 0 for identical points', () => {
    expect(haversineMiles(42.36, -71.06, 42.36, -71.06)).toBeCloseTo(0, 5);
  });

  it('matches reference distance Boston ↔ NYC (~190 mi)', () => {
    const d = haversineMiles(42.36, -71.06, 40.71, -74.01);
    expect(d).toBeGreaterThan(180);
    expect(d).toBeLessThan(200);
  });

  it('1° latitude ≈ 69 miles', () => {
    const d = haversineMiles(42.36, -71.06, 43.36, -71.06);
    expect(d).toBeCloseTo(69.05, 0);
  });

  it('is symmetric', () => {
    const a = haversineMiles(42.36, -71.06, 40.71, -74.01);
    const b = haversineMiles(40.71, -74.01, 42.36, -71.06);
    expect(a).toBeCloseTo(b, 6);
  });
});

describe('matchPhysiciansWithinRadius', () => {
  it('returns [] when no features lie within radius', () => {
    const result = matchPhysiciansWithinRadius(FIXTURE, { lat: 30, lng: -50 }, 5);
    expect(result).toEqual([]);
  });

  it('returns [] for empty feature list', () => {
    const result = matchPhysiciansWithinRadius([], CENTROID, 5);
    expect(result).toEqual([]);
  });

  it('attaches distanceMiles to each match', () => {
    const result = matchPhysiciansWithinRadius(FIXTURE, CENTROID, 5);
    for (const r of result) {
      expect(typeof r.properties.distanceMiles).toBe('number');
      expect(r.properties.distanceMiles).toBeGreaterThanOrEqual(0);
    }
  });

  it('orders results by ascending distance', () => {
    const result = matchPhysiciansWithinRadius(FIXTURE, CENTROID, 15);
    const npis = result.map((r) => r.properties.npi);
    // Within 15 mi of Boston centroid: 1, 2, 3, 4, 5 (TN excluded).
    expect(npis).toEqual([
      '1000000001',
      '1000000002',
      '1000000003',
      '1000000004',
      '1000000005',
    ]);
    for (let i = 1; i < result.length; i++) {
      expect(result[i].properties.distanceMiles).toBeGreaterThanOrEqual(
        result[i - 1].properties.distanceMiles,
      );
    }
  });

  it('5-mi query excludes ~9.7 mi feature and the TN feature', () => {
    const result = matchPhysiciansWithinRadius(FIXTURE, CENTROID, 5);
    const npis = result.map((r) => r.properties.npi);
    expect(npis).not.toContain('1000000005');
    expect(npis).not.toContain('2000000001');
  });

  it('includes suppressed-bene rows', () => {
    const result = matchPhysiciansWithinRadius(FIXTURE, CENTROID, 5);
    const suppressed = result.find((r) => r.properties.npi === '1000000003');
    expect(suppressed).toBeDefined();
    expect(suppressed!.properties.medicareBenes).toBeNull();
    expect(suppressed!.properties.medicareSuppressed).toBe(true);
  });

  it('exact-radius edge match: feature at ~5.008 mi included for 5 mi query (within ±0.01 mi tolerance)', () => {
    const result = matchPhysiciansWithinRadius(FIXTURE, CENTROID, 5);
    const edge = result.find((r) => r.properties.npi === '1000000004');
    expect(edge).toBeDefined();
    expect(edge!.properties.distanceMiles).toBeCloseTo(5, 1);
  });

  it('does not mutate original features', () => {
    const before = JSON.stringify(FIXTURE);
    matchPhysiciansWithinRadius(FIXTURE, CENTROID, 5);
    expect(JSON.stringify(FIXTURE)).toBe(before);
  });

  it('preserves feature properties on result (besides added distanceMiles)', () => {
    const result = matchPhysiciansWithinRadius(FIXTURE, CENTROID, 1);
    const center = result.find((r) => r.properties.npi === '1000000001');
    expect(center!.properties.name).toBe('Dr 1000000001');
    expect(center!.properties.taxonomy).toBe('207QG0300X');
    expect(center!.properties.cmsDataYear).toBe(2024);
  });
});
