/**
 * Standalone vitest tests for StatePickerComponent helpers.
 *
 * The component itself depends on Angular DI; here we cover the
 * registry-derived option list and the validation guard used by
 * `onChange`. The DI-bound dispatch (resolve via SearchJumpService)
 * is exercised via the .spec.ts file when ng test is unblocked.
 */

import {
  ALL_STATE_KEYS,
  LOADED_STATE_KEYS,
  STATE_REGISTRY,
  type StateKey,
} from '../state-registry';
import {
  buildStateOptions,
  isValidStateKey,
} from './state-picker';
import { BEACON_CONFIG } from '../beacon.config';

describe('buildStateOptions', () => {
  it('includes only states with published artifacts', () => {
    const options = buildStateOptions();
    expect(options.length).toBe(LOADED_STATE_KEYS.length);
    expect(options.length).toBeLessThan(ALL_STATE_KEYS.length);
    for (const o of options) {
      expect(STATE_REGISTRY[o.key].hasArtifacts).toBe(true);
    }
  });

  it('omits states without published artifacts', () => {
    const keys = buildStateOptions().map((o) => o.key);
    const unloaded = ALL_STATE_KEYS.filter(
      (k) => !STATE_REGISTRY[k].hasArtifacts,
    );
    for (const k of unloaded) {
      expect(keys).not.toContain(k);
    }
  });

  it('omits states disabled in BEACON_CONFIG', () => {
    const keys = buildStateOptions().map((o) => o.key);
    for (const k of BEACON_CONFIG.states.disabled) {
      expect(keys).not.toContain(k);
    }
  });

  it('sorts options alphabetically by full state name', () => {
    const options = buildStateOptions(['wy', 'ma', 'al', 'tn'] as StateKey[]);
    expect(options.map((o) => o.name)).toEqual([
      'Alabama',
      'Massachusetts',
      'Tennessee',
      'Wyoming',
    ]);
  });

  it('exposes registry name and lowercase key for each option', () => {
    const options = buildStateOptions(['ma'] as StateKey[]);
    expect(options[0].name).toBe(STATE_REGISTRY.ma.name);
    expect(options[0].key).toBe('ma');
  });

  it('returns empty when no states have artifacts', () => {
    expect(buildStateOptions([] as StateKey[])).toEqual([]);
  });
});

describe('isValidStateKey', () => {
  it('accepts every registered state key', () => {
    for (const key of ALL_STATE_KEYS) {
      expect(isValidStateKey(key)).toBe(true);
    }
  });

  it('rejects unknown values', () => {
    expect(isValidStateKey('')).toBe(false);
    expect(isValidStateKey('xx')).toBe(false);
    expect(isValidStateKey('massachusetts')).toBe(false);
    expect(isValidStateKey('MA')).toBe(false);
  });
});
