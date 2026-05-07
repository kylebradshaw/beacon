import type { FacilityAdapter, StateKey } from './state-registry';

/**
 * Coverage tier for a state's facility data. Drives the Phase 5 UI badges.
 *
 * - `full`: authoritative state-licensure list (download/scrape/manual) plus NPI both succeeded.
 *   Capacity numbers in the calculator are trustworthy.
 * - `partial`: at least one expected facility source succeeded, but not all.
 *   Calculator inputs are usable but flagged.
 * - `npi-only`: NPI Registry data only — no per-state licensed-capacity numbers.
 *   Capacity defaults to zero per facility; calculator should warn.
 * - `unavailable`: every expected facility source failed. No facility data for the state.
 */
export type FacilityTier = 'full' | 'partial' | 'npi-only' | 'unavailable';

/**
 * The kind of upstream source contributing facility records.
 *
 * - `dph` mirrors `FacilityData.source === 'dph'` and represents the per-state authoritative
 *   licensed-facility list, regardless of whether the data was downloaded, scraped, or loaded
 *   from a manual CSV.
 * - `npi` is the NPI Registry national API.
 * - `cms-home-health` is the CMS Home Health Compare CSV (national, filtered per state).
 */
export type DataQualitySourceKind = 'dph' | 'npi' | 'cms-home-health';

export interface SourceResult {
  kind: DataQualitySourceKind;
  ok: boolean;
  count: number;
  /** Optional human-readable note (e.g. error message when ok=false). */
  note?: string;
}

/**
 * Per-state ingest data-quality manifest. Emitted alongside the facility
 * GeoJSON so the frontend can render trust signals (Phase 5 UI badges).
 */
export interface DataQuality {
  state: StateKey;
  adapter: FacilityAdapter;
  tier: FacilityTier;
  sources: SourceResult[];
  /** ISO-8601 timestamp when this manifest was produced. */
  lastRefresh: string;
  warnings: string[];
}

/**
 * Resolve a coverage tier from the adapter type and the per-source results.
 *
 * The adapter declares which sources are expected to be authoritative for a state:
 * - `download`/`scrape`/`manual` adapters expect a per-state DPH-equivalent source AND NPI;
 *   both succeeding → `full`, NPI-only → `partial`, neither → `unavailable`.
 * - `npiOnly` adapter expects only NPI; NPI succeeding → `npi-only`, otherwise `unavailable`.
 *
 * `cms-home-health` is supplemental and never gates the tier.
 */
export function resolveTier(
  adapter: FacilityAdapter,
  sources: readonly SourceResult[],
): FacilityTier {
  const dphOk = sources.some((s) => s.kind === 'dph' && s.ok);
  const npiOk = sources.some((s) => s.kind === 'npi' && s.ok);

  switch (adapter) {
    case 'download':
    case 'scrape':
    case 'manual':
      if (dphOk && npiOk) return 'full';
      if (dphOk || npiOk) return 'partial';
      return 'unavailable';
    case 'npiOnly':
      return npiOk ? 'npi-only' : 'unavailable';
  }
}

interface BuildDataQualityArgs {
  state: StateKey;
  adapter: FacilityAdapter;
  sources: readonly SourceResult[];
  warnings?: readonly string[];
  now?: () => Date;
}

/**
 * Build a DataQuality manifest by deriving the tier from adapter + sources and
 * stamping a refresh time. Pure function — easy to unit-test.
 */
export function buildDataQuality(args: BuildDataQualityArgs): DataQuality {
  const now = args.now ?? (() => new Date());
  const warnings = [...(args.warnings ?? [])];
  const failed = args.sources.filter((s) => !s.ok);
  for (const f of failed) {
    warnings.push(
      f.note ? `${f.kind}: ${f.note}` : `${f.kind}: source unavailable`,
    );
  }
  return {
    state: args.state,
    adapter: args.adapter,
    tier: resolveTier(args.adapter, args.sources),
    sources: args.sources.map((s) => ({ ...s })),
    lastRefresh: now().toISOString(),
    warnings,
  };
}

/**
 * Construct a fully-`unavailable` DataQuality for a state whose adapter or
 * surrounding ingest step threw before any source could be attempted.
 */
export function buildUnavailableDataQuality(args: {
  state: StateKey;
  adapter: FacilityAdapter;
  reason: string;
  now?: () => Date;
}): DataQuality {
  const now = args.now ?? (() => new Date());
  return {
    state: args.state,
    adapter: args.adapter,
    tier: 'unavailable',
    sources: [],
    lastRefresh: now().toISOString(),
    warnings: [args.reason],
  };
}
