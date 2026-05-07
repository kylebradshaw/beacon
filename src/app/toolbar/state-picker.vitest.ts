/**
 * Standalone vitest tests for StatePickerComponent helpers.
 *
 * The component itself depends on Angular DI; here we cover the
 * registry-derived option list and the validation guard used by
 * `onChange`. The DI-bound dispatch (resolve via SearchJumpService)
 * is exercised via the .spec.ts file when ng test is unblocked.
 */

import { ALL_STATE_KEYS, STATE_REGISTRY } from '../state-registry';
import {
  buildStateOptions,
  isValidStateKey,
} from './state-picker';

describe('buildStateOptions', () => {
  it('includes every registered state', () => {
    const options = buildStateOptions();
    expect(options.length).toBe(ALL_STATE_KEYS.length);
  });

  it('includes all 50 states + DC (51 total)', () => {
    const options = buildStateOptions();
    expect(options.length).toBe(51);
  });

  it('sorts options alphabetically by full state name', () => {
    const options = buildStateOptions();
    const names = options.map((o) => o.name);
    const sorted = [...names].sort((a, b) => a.localeCompare(b));
    expect(names).toEqual(sorted);
  });

  it('places Alabama first and Wyoming last (alphabetical)', () => {
    const options = buildStateOptions();
    expect(options[0].name).toBe('Alabama');
    expect(options[options.length - 1].name).toBe('Wyoming');
  });

  it('exposes registry name and lowercase key for each option', () => {
    const options = buildStateOptions();
    const ma = options.find((o) => o.key === 'ma')!;
    expect(ma.name).toBe(STATE_REGISTRY.ma.name);
    expect(ma.key).toBe('ma');
  });

  it('includes DC and a sampling of mid-rollout states', () => {
    const keys = buildStateOptions().map((o) => o.key);
    expect(keys).toContain('dc');
    expect(keys).toContain('ca');
    expect(keys).toContain('fl');
    expect(keys).toContain('tx');
    expect(keys).toContain('ny');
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
