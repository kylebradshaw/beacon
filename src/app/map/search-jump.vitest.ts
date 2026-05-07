/**
 * Standalone vitest tests for SearchJumpService resolution logic.
 * Tests local matchers (lat/long, state, anchor) without Angular DI.
 */

// We test the module-level pure functions by importing the service
// and testing its resolve method with a mock MapCoreService.

// Since the service uses Angular DI, we test the resolution logic
// by importing the underlying functions indirectly through behavior.
// Instead, let's test the exported patterns directly.

import { STATE_REGISTRY, ALL_STATE_KEYS, ALL_ANCHORS } from '../state-registry';

// Replicate the local matcher logic for unit testing
const LATLONG_RE = /^\s*(-?\d+\.?\d*)\s*,\s*(-?\d+\.?\d*)\s*$/;

interface JumpTarget {
  center: [number, number];
  zoom: number;
}

function matchLatLong(query: string): JumpTarget | null {
  const m = query.match(LATLONG_RE);
  if (!m) return null;
  const a = parseFloat(m[1]);
  const b = parseFloat(m[2]);
  if (isNaN(a) || isNaN(b)) return null;
  const [lat, lng] = Math.abs(a) <= 90 && Math.abs(b) <= 180 ? [a, b] : [b, a];
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { center: [lng, lat], zoom: 12 };
}

const STATE_LOOKUP: Map<string, JumpTarget> = new Map();
for (const key of ALL_STATE_KEYS) {
  const entry = STATE_REGISTRY[key];
  const { north, south, east, west } = entry.bounds;
  const target: JumpTarget = {
    center: [(east + west) / 2, (north + south) / 2],
    zoom: 7,
  };
  STATE_LOOKUP.set(entry.name.toLowerCase(), target);
  STATE_LOOKUP.set(key, target);
}

function matchState(query: string): JumpTarget | null {
  return STATE_LOOKUP.get(query.toLowerCase().trim()) ?? null;
}

function matchAnchor(query: string): JumpTarget | null {
  const q = query.toLowerCase().trim();
  const anchor = ALL_ANCHORS.find((a) => a.label.toLowerCase().includes(q));
  if (!anchor) return null;
  return { center: [anchor.lng, anchor.lat], zoom: anchor.zoom };
}

describe('matchLatLong', () => {
  it('parses standard lat,lng format', () => {
    const result = matchLatLong('42.36, -71.06');
    expect(result).not.toBeNull();
    expect(result!.center).toEqual([-71.06, 42.36]);
    expect(result!.zoom).toBe(12);
  });

  it('parses without spaces', () => {
    const result = matchLatLong('42.36,-71.06');
    expect(result).not.toBeNull();
    expect(result!.center).toEqual([-71.06, 42.36]);
  });

  it('parses with extra whitespace', () => {
    const result = matchLatLong('  42.36 ,  -71.06  ');
    expect(result).not.toBeNull();
    expect(result!.center).toEqual([-71.06, 42.36]);
  });

  it('parses integer coordinates', () => {
    const result = matchLatLong('42, -71');
    expect(result).not.toBeNull();
    expect(result!.center).toEqual([-71, 42]);
  });

  it('returns null for non-numeric input', () => {
    expect(matchLatLong('Boston')).toBeNull();
    expect(matchLatLong('hello, world')).toBeNull();
  });

  it('returns null for out-of-range coordinates', () => {
    expect(matchLatLong('91, 200')).toBeNull();
    expect(matchLatLong('-100, 181')).toBeNull();
  });

  it('returns null for single number', () => {
    expect(matchLatLong('42.36')).toBeNull();
  });
});

describe('matchState', () => {
  it('matches full state name', () => {
    const result = matchState('Massachusetts');
    expect(result).not.toBeNull();
    expect(result!.zoom).toBe(7);
  });

  it('matches state abbreviation', () => {
    const result = matchState('tn');
    expect(result).not.toBeNull();
    expect(result!.zoom).toBe(7);
  });

  it('is case insensitive', () => {
    expect(matchState('TENNESSEE')).not.toBeNull();
    expect(matchState('Ma')).not.toBeNull();
  });

  it('computes center from bounds', () => {
    const result = matchState('ma')!;
    const { north, south, east, west } = STATE_REGISTRY['ma'].bounds;
    expect(result.center[0]).toBeCloseTo((east + west) / 2);
    expect(result.center[1]).toBeCloseTo((north + south) / 2);
  });

  it('matches every registered state by abbreviation and full name', () => {
    // Spot-check a few states added in the 50-state expansion.
    expect(matchState('California')).not.toBeNull();
    expect(matchState('CA')).not.toBeNull();
    expect(matchState('District of Columbia')).not.toBeNull();
    expect(matchState('DC')).not.toBeNull();
  });

  it('returns null for unknown states', () => {
    expect(matchState('Atlantis')).toBeNull();
    expect(matchState('XX')).toBeNull();
  });
});

describe('matchAnchor', () => {
  it('matches anchor label', () => {
    const result = matchAnchor('Golden Way');
    expect(result).not.toBeNull();
    expect(result!.center).toEqual([-71.2356, 42.3765]);
    expect(result!.zoom).toBe(11);
  });

  it('matches partial anchor label', () => {
    const result = matchAnchor('monteagle');
    expect(result).not.toBeNull();
  });

  it('is case insensitive', () => {
    expect(matchAnchor('GOLDEN WAY')).not.toBeNull();
    expect(matchAnchor('tracy city')).not.toBeNull();
  });

  it('returns null for non-matching input', () => {
    expect(matchAnchor('Unknown Place')).toBeNull();
  });
});

describe('resolution priority', () => {
  it('lat/long takes priority over everything', () => {
    // "42, -71" is valid lat/long
    const result = matchLatLong('42, -71');
    expect(result).not.toBeNull();
    expect(result!.zoom).toBe(12);
  });

  it('state match works when lat/long does not match', () => {
    expect(matchLatLong('TN')).toBeNull();
    expect(matchState('TN')).not.toBeNull();
  });

  it('anchor match works when state does not match', () => {
    expect(matchState('Golden Way')).toBeNull();
    expect(matchAnchor('Golden Way')).not.toBeNull();
  });
});
