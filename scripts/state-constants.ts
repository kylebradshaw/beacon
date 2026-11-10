import type { StateKey } from './state-registry';

/**
 * Per-state regulatory + economic inputs to the site-feasibility calculator
 * and acquisition scoring. Values are pulled from each state's Medicaid
 * (or equivalent program) reimbursement schedule and the regulatory text
 * governing adult day health space + staffing requirements.
 *
 * Mirror file: src/app/state-constants.ts. Both are kept in sync deliberately
 * so frontend (calculator UI) and backend (ingest scoring) read the same
 * values without an HTTP round-trip.
 */
export interface StateConstants {
  /** Medicaid daily reimbursement rate for adult day health, USD per day. */
  medicaidDailyRate: number;
  /** Required program space per participant, square feet. */
  spaceSqftPerParticipant: number;
  /** Basic-care staffing ratio: 1 staff per N participants. */
  basicCareStaffRatio: number;
  /** Complex-care staffing ratio: 1 staff per N participants. */
  complexCareStaffRatio: number;
  /** Citation/source for these values (program name + regulatory cite). */
  source: string;
}

/**
 * Default fallback values: MassHealth ADH program rate + 105 CMR 158.
 * Returned for any state whose constants have not yet been curated, paired
 * with a warning so the calculator UI can flag "using defaults" to analysts.
 */
export const DEFAULT_STATE_CONSTANTS: StateConstants = {
  medicaidDailyRate: 156,
  spaceSqftPerParticipant: 50,
  basicCareStaffRatio: 6,
  complexCareStaffRatio: 4,
  source: 'MA defaults: MassHealth ADH program rate; 105 CMR 158.045 (space); 105 CMR 158.032 (staffing)',
};

/**
 * Per-state authoritative values. A state appearing here is fully curated:
 * researched, sourced, and ready to drive feasibility math. States absent
 * from this table fall back to DEFAULT_STATE_CONSTANTS via the resolver.
 */
export const STATE_CONSTANTS: Partial<Record<StateKey, StateConstants>> = {
  ma: {
    medicaidDailyRate: 156,
    spaceSqftPerParticipant: 50,
    basicCareStaffRatio: 6,
    complexCareStaffRatio: 4,
    source: 'MassHealth ADH program rate; 105 CMR 158.045 (space); 105 CMR 158.032 (staffing)',
  },
  il: {
    medicaidDailyRate: 125.92,
    spaceSqftPerParticipant: 40,
    basicCareStaffRatio: 7,
    complexCareStaffRatio: 7,
    source:
      'IDoA Community Care Program fee schedule eff. 2026-01-01: $16.84/hr adult day service (S5100) x 6 h assumed + 2 x $12.44 transport (T2003); ' +
      '89 Ill. Adm. Code 240.1550(b)(2) (space); 240.1555(c) sliding staff table approximated as its 1:7 marginal rate (staffing)',
  },
};

export interface ResolvedStateConstants {
  values: StateConstants;
  /** True when no curated entry exists and DEFAULT_STATE_CONSTANTS is in use. */
  usingDefaults: boolean;
  /** Human-readable warning when defaulted; null when curated. */
  warning: string | null;
}

export function resolveStateConstants(stateKey: StateKey): ResolvedStateConstants {
  const curated = STATE_CONSTANTS[stateKey];
  if (curated) {
    return { values: { ...curated }, usingDefaults: false, warning: null };
  }
  return {
    values: { ...DEFAULT_STATE_CONSTANTS },
    usingDefaults: true,
    warning: `No curated constants for "${stateKey}" — using MA defaults. Verify before pitching.`,
  };
}
