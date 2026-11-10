import { describe, it, expect } from 'vitest';
import {
  DEFAULT_STATE_CONSTANTS,
  STATE_CONSTANTS,
  resolveStateConstants,
  type StateConstants,
} from './state-constants';
import { ALL_STATE_KEYS, type StateKey } from './state-registry';

describe('StateConstants (frontend mirror)', () => {
  it('DEFAULT_STATE_CONSTANTS reflects the documented MA values', () => {
    expect(DEFAULT_STATE_CONSTANTS.medicaidDailyRate).toBe(156);
    expect(DEFAULT_STATE_CONSTANTS.spaceSqftPerParticipant).toBe(50);
    expect(DEFAULT_STATE_CONSTANTS.basicCareStaffRatio).toBe(6);
    expect(DEFAULT_STATE_CONSTANTS.complexCareStaffRatio).toBe(4);
  });

  it('MA is curated with the documented MassHealth values', () => {
    const ma = STATE_CONSTANTS.ma;
    expect(ma).toBeDefined();
    expect(ma!.medicaidDailyRate).toBe(156);
    expect(ma!.source).toMatch(/MassHealth|105 CMR 158/);
  });

  it('every key in STATE_CONSTANTS is a registered StateKey', () => {
    for (const key of Object.keys(STATE_CONSTANTS)) {
      expect(ALL_STATE_KEYS).toContain(key as StateKey);
    }
  });

  describe('resolveStateConstants', () => {
    it('returns curated MA values without defaulting', () => {
      const r = resolveStateConstants('ma');
      expect(r.values.medicaidDailyRate).toBe(156);
      expect(r.usingDefaults).toBe(false);
      expect(r.warning).toBeNull();
    });

    it('returns curated IL values without defaulting', () => {
      const r = resolveStateConstants('il');
      expect(r.usingDefaults).toBe(false);
      expect(r.warning).toBeNull();
      expect(r.values.medicaidDailyRate).toBe(125.92);
      expect(r.values.spaceSqftPerParticipant).toBe(40);
    });

    it('returns documented defaults for an uncurated state with a warning', () => {
      const r = resolveStateConstants('fl');
      expect(r.values).toEqual(DEFAULT_STATE_CONSTANTS);
      expect(r.usingDefaults).toBe(true);
      expect(r.warning).not.toBeNull();
      expect(r.warning).toContain('fl');
    });

    it('every registered state resolves cleanly', () => {
      for (const key of ALL_STATE_KEYS) {
        const r = resolveStateConstants(key);
        expect(r.values.medicaidDailyRate).toBeGreaterThan(0);
        expect(r.values.spaceSqftPerParticipant).toBeGreaterThan(0);
      }
    });

    it('resolved values are isolated copies — caller mutation does not leak', () => {
      const r1 = resolveStateConstants('fl');
      r1.values.medicaidDailyRate = 999;
      const r2 = resolveStateConstants('ca');
      expect(r2.values.medicaidDailyRate).toBe(DEFAULT_STATE_CONSTANTS.medicaidDailyRate);
    });

    it('returns the same shape — values, usingDefaults, warning — for all keys', () => {
      const ensureShape = (key: StateKey) => {
        const r = resolveStateConstants(key);
        expect(r).toHaveProperty('values');
        expect(r).toHaveProperty('usingDefaults');
        expect(r).toHaveProperty('warning');
        const v: StateConstants = r.values;
        expect(typeof v.medicaidDailyRate).toBe('number');
      };
      ensureShape('ma');
      ensureShape('il');
      ensureShape('tn');
      ensureShape('fl');
      ensureShape('dc');
    });
  });

  it('frontend and ingest constants modules export identical default values', async () => {
    // Twin-mirror contract: scripts/state-constants.ts ↔ src/app/state-constants.ts.
    // If these drift, ingest scoring and the calculator UI will diverge.
    const backend = await import('../../scripts/state-constants');
    expect(DEFAULT_STATE_CONSTANTS).toEqual(backend.DEFAULT_STATE_CONSTANTS);
    expect(STATE_CONSTANTS).toEqual(backend.STATE_CONSTANTS);
  });
});
