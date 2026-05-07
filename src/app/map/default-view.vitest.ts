import { describe, it, expect } from 'vitest';
import {
  computeDefaultBounds,
  unionBounds,
  USA_FALLBACK_BOUNDS,
} from './default-view';
import { STATE_REGISTRY, LOADED_STATE_KEYS } from '../state-registry';

describe('computeDefaultBounds', () => {
  it('returns USA fallback when no states are loaded', () => {
    expect(computeDefaultBounds([])).toEqual(USA_FALLBACK_BOUNDS);
  });

  it('returns the single-state bounds when one state is loaded', () => {
    const result = computeDefaultBounds(['ma']);
    const ma = STATE_REGISTRY.ma.bounds;
    expect(result.sw).toEqual([ma.west, ma.south]);
    expect(result.ne).toEqual([ma.east, ma.north]);
  });

  it('unions bounds across loaded states', () => {
    const result = computeDefaultBounds(['ma', 'tn']);
    const ma = STATE_REGISTRY.ma.bounds;
    const tn = STATE_REGISTRY.tn.bounds;
    expect(result.sw[0]).toBe(Math.min(ma.west, tn.west));
    expect(result.sw[1]).toBe(Math.min(ma.south, tn.south));
    expect(result.ne[0]).toBe(Math.max(ma.east, tn.east));
    expect(result.ne[1]).toBe(Math.max(ma.north, tn.north));
  });

  it('defaults to LOADED_STATE_KEYS when no argument is passed', () => {
    const explicit = computeDefaultBounds(LOADED_STATE_KEYS);
    const implicit = computeDefaultBounds();
    expect(implicit).toEqual(explicit);
  });
});

describe('unionBounds', () => {
  it('returns null on an empty list (caller decides fallback)', () => {
    expect(unionBounds([])).toBeNull();
  });

  it('frames the lower 48 in the USA fallback', () => {
    // Sanity-check the fallback covers MA + TN, the two states currently
    // loaded — i.e. the fallback is at least as wide as the union of loaded.
    const loaded = LOADED_STATE_KEYS.map((k) => STATE_REGISTRY[k]);
    const loadedUnion = unionBounds(loaded)!;
    expect(USA_FALLBACK_BOUNDS.sw[0]).toBeLessThanOrEqual(loadedUnion.sw[0]);
    expect(USA_FALLBACK_BOUNDS.sw[1]).toBeLessThanOrEqual(loadedUnion.sw[1]);
    expect(USA_FALLBACK_BOUNDS.ne[0]).toBeGreaterThanOrEqual(loadedUnion.ne[0]);
    expect(USA_FALLBACK_BOUNDS.ne[1]).toBeGreaterThanOrEqual(loadedUnion.ne[1]);
  });
});
