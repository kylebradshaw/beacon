/**
 * Homecare utilization estimator constants.
 * Mirrored from scripts/utilization-estimator.ts so the methodology panel
 * can reference the exact same values used at ingest time.
 */

/** National average: fraction of 65+ population with a disability */
export const NATIONAL_DISABILITY_RATE = 0.46;

/** Rural counties tend slightly higher */
export const RURAL_DISABILITY_RATE = 0.48;

/** Fraction of 65+ who are enrolled in Medicare */
export const MEDICARE_UPTAKE = 0.94;

/** Symmetric confidence band applied to point estimates */
export const CONFIDENCE_BAND = 0.25;
