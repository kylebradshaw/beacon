import type { FacilityAdapter, StateKey } from '../state-registry';

/**
 * Frontend mirror of the per-state data-quality manifest shape produced by
 * the ingest pipeline (`scripts/data-quality.ts`). Mirrored rather than
 * imported so the frontend type-graph stays free of Node-only imports.
 *
 * Drift between the two definitions is intentional only when the on-disk
 * shape changes; otherwise keep them in lockstep.
 */
export type FacilityTier = 'full' | 'partial' | 'npi-only' | 'unavailable';

export type DataQualitySourceKind = 'dph' | 'npi' | 'cms-home-health';

export interface SourceResult {
  kind: DataQualitySourceKind;
  ok: boolean;
  count: number;
  note?: string;
}

export interface DataQuality {
  state: StateKey;
  adapter: FacilityAdapter;
  tier: FacilityTier;
  sources: SourceResult[];
  /** ISO-8601 timestamp when the manifest was produced. */
  lastRefresh: string;
  warnings: string[];
}

/** Short label for the badge. Plain English, single line. */
export function tierLabel(tier: FacilityTier): string {
  switch (tier) {
    case 'full':
      return 'Full coverage';
    case 'partial':
      return 'Partial coverage';
    case 'npi-only':
      return 'NPI-only';
    case 'unavailable':
      return 'Unavailable';
  }
}

/**
 * One-sentence plain-language explanation of the tier. Suitable for direct
 * display in a tooltip or a legend description without further composition.
 */
export function tierExplanation(tier: FacilityTier): string {
  switch (tier) {
    case 'full':
      return 'State licensure list and NPI Registry both available — facility capacity is trustworthy.';
    case 'partial':
      return 'Only one of state licensure or NPI Registry returned data — facility numbers are usable but flagged.';
    case 'npi-only':
      return 'NPI Registry only — facilities are visible but capacity is not published. Treat capacity as unknown.';
    case 'unavailable':
      return 'No facility sources returned data for this state. Render with caution.';
  }
}

/**
 * Matches the manual ingest adapter's warning when a state licensure list
 * carries no capacity (scripts/facility-fetcher-adapter.ts, manualListWarnings).
 */
const NO_CAPACITY_WARNING = 'have no published capacity';

/**
 * Tier explanation for a specific state. A `full` state whose licensure list
 * has no capacity (for example IL) must not claim capacity is trustworthy.
 */
export function dataQualityExplanation(dq: Pick<DataQuality, 'tier' | 'warnings'>): string {
  if (dq.tier === 'full' && dq.warnings.some((w) => w.includes(NO_CAPACITY_WARNING))) {
    return 'State licensure list and NPI Registry both available, but the state list does not publish capacity. Treat capacity as unknown.';
  }
  return tierExplanation(dq.tier);
}

/**
 * CSS class suffix for the tier badge. Caller composes
 * `tier-badge tier-${badgeVariant(tier)}` to apply tier-specific styling.
 */
export function badgeVariant(tier: FacilityTier): string {
  return tier;
}

/**
 * Render an ISO-8601 timestamp as a short relative phrase suitable for a
 * "Updated …" line in the legend. Falls back to the original string if it
 * cannot be parsed. `now` is injectable for deterministic tests.
 */
export function formatRelativeRefresh(iso: string, now: Date = new Date()): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return iso;
  const deltaMs = now.getTime() - t;
  if (deltaMs < 0) return 'just now';

  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  const week = 7 * day;
  const month = 30 * day;
  const year = 365 * day;

  if (deltaMs < minute) return 'just now';
  if (deltaMs < hour) {
    const m = Math.round(deltaMs / minute);
    return `${m} minute${m === 1 ? '' : 's'} ago`;
  }
  if (deltaMs < day) {
    const h = Math.round(deltaMs / hour);
    return `${h} hour${h === 1 ? '' : 's'} ago`;
  }
  if (deltaMs < week) {
    const d = Math.round(deltaMs / day);
    return `${d} day${d === 1 ? '' : 's'} ago`;
  }
  if (deltaMs < month) {
    const w = Math.round(deltaMs / week);
    return `${w} week${w === 1 ? '' : 's'} ago`;
  }
  if (deltaMs < year) {
    const mo = Math.round(deltaMs / month);
    return `${mo} month${mo === 1 ? '' : 's'} ago`;
  }
  const y = Math.round(deltaMs / year);
  return `${y} year${y === 1 ? '' : 's'} ago`;
}
