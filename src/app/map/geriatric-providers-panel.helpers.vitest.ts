import { describe, it, expect } from 'vitest';
import type { PhysicianResult } from './physician-layer.service';
import {
  COLLAPSED_LIMIT,
  DEFAULT_RADIUS,
  DEFAULT_SORT,
  RADIUS_OPTIONS,
  sortProviders,
  topN,
} from './geriatric-providers-panel.helpers';

function makeResult(
  npi: string,
  medicareBenes: number | null,
  distanceMiles: number,
  overrides: Partial<PhysicianResult['properties']> = {},
): PhysicianResult {
  return {
    type: 'Feature',
    properties: {
      npi,
      name: `Dr ${npi}`,
      taxonomy: '207QG0300X',
      practiceName: null,
      practiceAddress: '1 Main St, Anywhere',
      medicareBenes,
      medicareSuppressed: medicareBenes === null,
      acceptingNewMedicare: true,
      graduationYear: 2000,
      cmsDataYear: 2024,
      distanceMiles,
      ...overrides,
    },
    geometry: { type: 'Point', coordinates: [-71, 42] },
  };
}

describe('sortProviders', () => {
  it('sorts descending by medicareBenes by default', () => {
    const input = [
      makeResult('a', 50, 1),
      makeResult('b', 200, 2),
      makeResult('c', 100, 3),
    ];
    const out = sortProviders(input, 'desc');
    expect(out.map((r) => r.properties.npi)).toEqual(['b', 'c', 'a']);
  });

  it('sorts ascending when direction is asc', () => {
    const input = [
      makeResult('a', 50, 1),
      makeResult('b', 200, 2),
      makeResult('c', 100, 3),
    ];
    const out = sortProviders(input, 'asc');
    expect(out.map((r) => r.properties.npi)).toEqual(['a', 'c', 'b']);
  });

  it('places null medicareBenes at the bottom regardless of direction', () => {
    const input = [
      makeResult('a', null, 1),
      makeResult('b', 100, 2),
      makeResult('c', 50, 3),
    ];
    const desc = sortProviders(input, 'desc');
    expect(desc.map((r) => r.properties.npi)).toEqual(['b', 'c', 'a']);
    const asc = sortProviders(input, 'asc');
    expect(asc.map((r) => r.properties.npi)).toEqual(['c', 'b', 'a']);
  });

  it('breaks ties by ascending distance', () => {
    const input = [
      makeResult('far', 100, 8),
      makeResult('near', 100, 1),
      makeResult('mid', 100, 4),
    ];
    const out = sortProviders(input, 'desc');
    expect(out.map((r) => r.properties.npi)).toEqual(['near', 'mid', 'far']);
  });

  it('orders all-null bucket by ascending distance', () => {
    const input = [
      makeResult('far', null, 9),
      makeResult('near', null, 1),
    ];
    const out = sortProviders(input, 'desc');
    expect(out.map((r) => r.properties.npi)).toEqual(['near', 'far']);
  });

  it('does not mutate the input array', () => {
    const input = [
      makeResult('a', 50, 1),
      makeResult('b', 200, 2),
    ];
    const before = input.map((r) => r.properties.npi);
    sortProviders(input, 'desc');
    expect(input.map((r) => r.properties.npi)).toEqual(before);
  });

  it('returns an empty array for empty input', () => {
    expect(sortProviders([], 'desc')).toEqual([]);
  });
});

describe('topN', () => {
  it('returns the first N items', () => {
    const out = topN([1, 2, 3, 4, 5], 3);
    expect(out).toEqual([1, 2, 3]);
  });

  it('returns the full list when N >= length', () => {
    const out = topN([1, 2, 3], 10);
    expect(out).toEqual([1, 2, 3]);
  });

  it('returns empty for N === 0', () => {
    expect(topN([1, 2, 3], 0)).toEqual([]);
  });

  it('does not mutate the input array', () => {
    const input = [1, 2, 3, 4];
    topN(input, 2);
    expect(input).toEqual([1, 2, 3, 4]);
  });
});

describe('panel constants', () => {
  it('exposes 3, 5, 10 radius options', () => {
    expect([...RADIUS_OPTIONS]).toEqual([3, 5, 10]);
  });

  it('defaults radius=5, sort=desc, collapsed limit=8', () => {
    expect(DEFAULT_RADIUS).toBe(5);
    expect(DEFAULT_SORT).toBe('desc');
    expect(COLLAPSED_LIMIT).toBe(8);
  });
});
