import { describe, it, expect } from 'vitest';
import {
  DEFAULT_STATE_CONSTANTS,
  STATE_CONSTANTS,
  resolveStateConstants,
  type StateConstants,
} from '../state-constants';
import { ALL_STATE_KEYS, type StateKey } from '../state-registry';

describe('StateConstants', () => {
  it('DEFAULT_STATE_CONSTANTS reflects the documented MA values', () => {
    // Source of truth lives in 105 CMR 158 + MassHealth ADH program rate.
    // These are the values the rest of the system falls back to until each
    // state is independently researched and curated.
    expect(DEFAULT_STATE_CONSTANTS.medicaidDailyRate).toBe(156);
    expect(DEFAULT_STATE_CONSTANTS.spaceSqftPerParticipant).toBe(50);
    expect(DEFAULT_STATE_CONSTANTS.basicCareStaffRatio).toBe(6);
    expect(DEFAULT_STATE_CONSTANTS.complexCareStaffRatio).toBe(4);
    expect(DEFAULT_STATE_CONSTANTS.source.length).toBeGreaterThan(0);
  });

  it('MA is fully curated with the documented MassHealth values', () => {
    const ma = STATE_CONSTANTS.ma;
    expect(ma).toBeDefined();
    expect(ma!.medicaidDailyRate).toBe(156);
    expect(ma!.spaceSqftPerParticipant).toBe(50);
    expect(ma!.basicCareStaffRatio).toBe(6);
    expect(ma!.complexCareStaffRatio).toBe(4);
    expect(ma!.source).toMatch(/MassHealth|105 CMR 158/);
  });

  it('IL is curated from the CCP fee schedule and 89 Ill. Adm. Code 240', () => {
    const il = STATE_CONSTANTS.il;
    expect(il).toBeDefined();
    expect(il!.medicaidDailyRate).toBeCloseTo(16.84 * 6 + 2 * 12.44, 2);
    expect(il!.spaceSqftPerParticipant).toBe(40);
    expect(il!.basicCareStaffRatio).toBe(7);
    expect(il!.complexCareStaffRatio).toBe(7);
    expect(il!.source).toMatch(/S5100/);
    expect(il!.source).toMatch(/240\.1550/);
    expect(il!.source).toMatch(/240\.1555/);
  });

  it('every key in STATE_CONSTANTS is a registered StateKey', () => {
    for (const key of Object.keys(STATE_CONSTANTS)) {
      expect(ALL_STATE_KEYS).toContain(key as StateKey);
    }
  });

  it('every StateConstants entry exposes the full shape', () => {
    const requiredFields: (keyof StateConstants)[] = [
      'medicaidDailyRate',
      'spaceSqftPerParticipant',
      'basicCareStaffRatio',
      'complexCareStaffRatio',
      'source',
    ];
    for (const [, c] of Object.entries(STATE_CONSTANTS)) {
      const constants = c as StateConstants;
      for (const f of requiredFields) {
        expect(constants[f]).toBeDefined();
      }
      expect(constants.medicaidDailyRate).toBeGreaterThan(0);
      expect(constants.spaceSqftPerParticipant).toBeGreaterThan(0);
      expect(constants.basicCareStaffRatio).toBeGreaterThan(0);
      expect(constants.complexCareStaffRatio).toBeGreaterThan(0);
    }
  });

  describe('resolveStateConstants', () => {
    it('returns curated MA values with no default flag', () => {
      const r = resolveStateConstants('ma');
      expect(r.values.medicaidDailyRate).toBe(156);
      expect(r.values.spaceSqftPerParticipant).toBe(50);
      expect(r.usingDefaults).toBe(false);
      expect(r.warning).toBeNull();
    });

    it('returns documented MA defaults for an uncurated state with a warning', () => {
      const r = resolveStateConstants('fl');
      expect(r.values).toEqual(DEFAULT_STATE_CONSTANTS);
      expect(r.usingDefaults).toBe(true);
      expect(r.warning).not.toBeNull();
      expect(r.warning).toContain('fl');
    });

    it('warning text references the registered state key for analyst trust signals', () => {
      const r = resolveStateConstants('tx');
      expect(r.warning).toContain('tx');
      expect(r.warning).toMatch(/default|fallback|using/i);
    });

    it('every registered state resolves without throwing — uncurated entries fall back cleanly', () => {
      for (const key of ALL_STATE_KEYS) {
        const r = resolveStateConstants(key);
        expect(r.values.medicaidDailyRate).toBeGreaterThan(0);
        expect(typeof r.usingDefaults).toBe('boolean');
        // Curated states have null warning; uncurated states have a string
        if (r.usingDefaults) {
          expect(typeof r.warning).toBe('string');
        } else {
          expect(r.warning).toBeNull();
        }
      }
    });

    it('does not mutate DEFAULT_STATE_CONSTANTS across calls', () => {
      const before = { ...DEFAULT_STATE_CONSTANTS };
      const r = resolveStateConstants('fl');
      // Caller mutating the returned values must not affect the next resolution
      r.values.medicaidDailyRate = 999;
      const r2 = resolveStateConstants('ca');
      expect(r2.values.medicaidDailyRate).toBe(before.medicaidDailyRate);
      expect(DEFAULT_STATE_CONSTANTS.medicaidDailyRate).toBe(before.medicaidDailyRate);
    });
  });
});
