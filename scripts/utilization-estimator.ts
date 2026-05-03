import type { CountyUtilizationRate } from './utilization-rate-loader';

/** National average: fraction of 65+ population with a disability */
export const NATIONAL_DISABILITY_RATE = 0.46;

/** Rural counties tend slightly higher */
export const RURAL_DISABILITY_RATE = 0.48;

/** Fraction of 65+ who are enrolled in Medicare */
export const MEDICARE_UPTAKE = 0.94;

/** Symmetric confidence band applied to point estimates */
export const CONFIDENCE_BAND = 0.25;

export interface TractInputs {
  pop65plus: number;
  pop65plusWithDisability: number | null;
  countyFips: string;
}

export interface UtilizationEstimate {
  eligible: number | null;
  receiving: number | null;
  gap: number | null;
  confidenceLow: number | null;
  confidenceHigh: number | null;
  missingFields: string[];
}

/**
 * Estimate homecare utilization for a single census tract.
 *
 * - eligible: measured disability count (B18101) when available,
 *   else pop65plus * national disability rate fallback.
 * - receiving: pop65plus * Medicare uptake * county HH utilization rate.
 * - gap: eligible - receiving (null if either input is null).
 */
export function estimateUtilization(
  tract: TractInputs,
  countyRates: Map<string, CountyUtilizationRate>,
): UtilizationEstimate {
  const missingFields: string[] = [];

  // --- Eligible ---
  let eligible: number | null = null;
  if (tract.pop65plusWithDisability !== null && tract.pop65plusWithDisability >= 0) {
    eligible = tract.pop65plusWithDisability;
  } else {
    // Fallback: apply national disability rate
    eligible = Math.round(tract.pop65plus * NATIONAL_DISABILITY_RATE);
    missingFields.push('B18101 (disability by age) — used national rate fallback');
  }

  // --- Receiving ---
  let receiving: number | null = null;
  const countyRate = countyRates.get(tract.countyFips);
  if (countyRate) {
    const medicarePop = tract.pop65plus * MEDICARE_UPTAKE;
    receiving = Math.round(medicarePop * countyRate.homeHealthPct);
  } else {
    missingFields.push('County HH rate — no CMS data for county ' + tract.countyFips);
  }

  // --- Gap ---
  const gap = eligible !== null && receiving !== null
    ? Math.max(0, eligible - receiving)
    : null;

  // --- Confidence bounds (on the gap) ---
  const confidenceLow = gap !== null ? Math.round(gap * (1 - CONFIDENCE_BAND)) : null;
  const confidenceHigh = gap !== null ? Math.round(gap * (1 + CONFIDENCE_BAND)) : null;

  return { eligible, receiving, gap, confidenceLow, confidenceHigh, missingFields };
}
