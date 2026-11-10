import { describe, it, expect } from 'vitest';
import { BEACON_CONFIG } from './beacon.config';
import {
  ALL_ANCHORS,
  ALL_STATE_KEYS,
  LOADED_STATE_KEYS,
  STATE_REGISTRY,
  isStateLoaded,
  loadedStateKeys,
} from './state-registry';

describe('loadedStateKeys (frontend mirror)', () => {
  it('excludes disabled keys even when their artifacts are published', () => {
    expect(loadedStateKeys(STATE_REGISTRY, ['tn'])).toEqual(['il', 'ma', 'oh']);
  });

  it('includes TN when the disabled list is empty', () => {
    expect(loadedStateKeys(STATE_REGISTRY, [])).toEqual(['il', 'ma', 'oh', 'tn']);
  });

  it('keeps states with hasArtifacts=false excluded', () => {
    const keys = loadedStateKeys(STATE_REGISTRY, []);
    expect(keys).not.toContain('fl');
    expect(keys).not.toContain('ny');
    for (const k of keys) {
      expect(STATE_REGISTRY[k].hasArtifacts).toBe(true);
    }
  });
});

describe('LOADED_STATE_KEYS (frontend mirror)', () => {
  it('derives from BEACON_CONFIG.states.disabled', () => {
    expect(LOADED_STATE_KEYS).toEqual(loadedStateKeys(STATE_REGISTRY, BEACON_CONFIG.states.disabled));
    expect(LOADED_STATE_KEYS).not.toContain('tn');
  });

  it('keeps a disabled state registered, with its anchors searchable', () => {
    expect(ALL_STATE_KEYS).toContain('tn');
    expect(ALL_ANCHORS.map((a) => a.label)).toContain('Monteagle');
  });
});

describe('isStateLoaded', () => {
  it('is true for loaded states', () => {
    expect(isStateLoaded('ma')).toBe(true);
    expect(isStateLoaded('oh')).toBe(true);
    expect(isStateLoaded('il')).toBe(true);
  });

  it('is false for a disabled state and for a state without artifacts', () => {
    expect(isStateLoaded('tn')).toBe(false);
    expect(isStateLoaded('fl')).toBe(false);
  });
});
