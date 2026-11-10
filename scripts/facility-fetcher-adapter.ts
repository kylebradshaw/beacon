import { fetchFacilities, geocodeAddress } from './facility-fetcher';
import { fetchNpiFacilities } from './npi-fetcher';
import { parseHomeHealthCsv } from './home-health-fetcher';
import {
  buildDataQuality,
  type DataQuality,
  type SourceResult,
} from './data-quality';
import type { FacilityData } from './types';
import type { StateEntry, StateKey } from './state-registry';

/**
 * Phase 4: per-state facility ingestion is routed through a single adapter
 * dispatcher (`runFacilityAdapter`). Each `StateEntry.adapter` value selects
 * one of four implementations; all four return the same normalized shape
 * (`FacilityFetchResult`) so the caller (ingest pipeline) is adapter-agnostic.
 *
 * The dispatcher itself never throws on a per-source failure — DPH file
 * missing, NPI API erroring, etc. are caught and recorded as failed
 * `SourceResult`s. The resulting `DataQuality.tier` is derived from which
 * sources actually succeeded. State-level failures (e.g. unknown adapter
 * type, programmer error) bubble up to the caller for ingest-level
 * failure isolation in `main()`.
 */

export interface FacilityFetchContext {
  /** HTTP fetch for tests. Defaults to global fetch. */
  fetchFn?: typeof fetch;
  /** DPH Excel buffer for the `download` adapter. Null/undefined = source unavailable. */
  dphExcel?: ArrayBuffer | null;
  /** Manual CSV body for the `manual` adapter. Null/undefined = source unavailable. */
  manualCsvText?: string | null;
  /** CMS Home Health CSV body. Optional supplemental source for any adapter. */
  cmsHomeHealthCsvText?: string | null;
  /** Facility type for DPH parsing. Defaults to "Adult Day Health". */
  facilityType?: string;
  /** Clock injection for tests. Defaults to () => new Date(). */
  now?: () => Date;
}

export interface FacilityFetchResult {
  facilities: FacilityData[];
  dataQuality: DataQuality;
}

const DEFAULT_FACILITY_TYPE = 'Adult Day Health';

async function downloadAdapter(
  entry: StateEntry,
  ctx: FacilityFetchContext,
): Promise<FacilityFetchResult> {
  const sources: SourceResult[] = [];
  const facilities: FacilityData[] = [];
  const facilityType = ctx.facilityType ?? DEFAULT_FACILITY_TYPE;

  if (ctx.dphExcel) {
    try {
      const dph = await fetchFacilities(ctx.dphExcel, ctx.fetchFn, facilityType);
      facilities.push(...dph);
      sources.push({ kind: 'dph', ok: true, count: dph.length });
    } catch (err) {
      sources.push({
        kind: 'dph',
        ok: false,
        count: 0,
        note: err instanceof Error ? err.message : String(err),
      });
    }
  } else {
    sources.push({
      kind: 'dph',
      ok: false,
      count: 0,
      note: 'DPH source not provided',
    });
  }

  await appendNpi(entry, ctx, facilities, sources);
  await appendCmsHomeHealth(entry, ctx, facilities, sources);

  return {
    facilities,
    dataQuality: buildDataQuality({
      state: entry.key as StateKey,
      adapter: entry.adapter,
      sources,
      now: ctx.now,
    }),
  };
}

async function manualAdapter(
  entry: StateEntry,
  ctx: FacilityFetchContext,
): Promise<FacilityFetchResult> {
  const sources: SourceResult[] = [];
  const facilities: FacilityData[] = [];

  const warnings: string[] = [];

  if (ctx.manualCsvText) {
    try {
      const records = parseManualLicensureCsv(ctx.manualCsvText, entry.npiState);
      const geocoded = await geocodeManualRecords(records, ctx.fetchFn);
      facilities.push(...geocoded);
      sources.push({ kind: 'dph', ok: true, count: geocoded.length });
      warnings.push(...manualListWarnings(records.length, geocoded));
    } catch (err) {
      sources.push({
        kind: 'dph',
        ok: false,
        count: 0,
        note: err instanceof Error ? err.message : String(err),
      });
    }
  } else {
    sources.push({
      kind: 'dph',
      ok: false,
      count: 0,
      note: 'manual CSV not provided',
    });
  }

  await appendNpi(entry, ctx, facilities, sources);
  await appendCmsHomeHealth(entry, ctx, facilities, sources);

  return {
    facilities,
    dataQuality: buildDataQuality({
      state: entry.key as StateKey,
      adapter: entry.adapter,
      sources,
      warnings,
      now: ctx.now,
    }),
  };
}

function manualListWarnings(rowCount: number, geocoded: FacilityData[]): string[] {
  const warnings: string[] = [];
  const skipped = rowCount - geocoded.length;
  if (skipped > 0) {
    warnings.push(`dph: ${skipped} of ${rowCount} manual CSV rows could not be geocoded and were skipped`);
  }
  const noCapacity = geocoded.filter((f) => f.capacity === 0).length;
  if (noCapacity > 0) {
    warnings.push(
      `dph: ${noCapacity} of ${geocoded.length} licensed facilities have no published capacity; feasibility math treats them as 0`,
    );
  }
  return warnings;
}

async function scrapeAdapter(
  entry: StateEntry,
  ctx: FacilityFetchContext,
): Promise<FacilityFetchResult> {
  const sources: SourceResult[] = [];
  const facilities: FacilityData[] = [];

  // Scraping implementations are intentionally deferred to Phase 8 (state-rollout
  // queue + adapter onboarding harness). Until then, any state declaring
  // adapter='scrape' produces a "scrape adapter not implemented" failed source
  // and falls through to NPI for whatever facility coverage that gives.
  sources.push({
    kind: 'dph',
    ok: false,
    count: 0,
    note: 'scrape adapter not implemented (Phase 8)',
  });

  await appendNpi(entry, ctx, facilities, sources);
  await appendCmsHomeHealth(entry, ctx, facilities, sources);

  return {
    facilities,
    dataQuality: buildDataQuality({
      state: entry.key as StateKey,
      adapter: entry.adapter,
      sources,
      warnings: [`Scrape adapter for ${entry.key} not implemented yet — falling back to NPI-only data.`],
      now: ctx.now,
    }),
  };
}

async function npiOnlyAdapter(
  entry: StateEntry,
  ctx: FacilityFetchContext,
): Promise<FacilityFetchResult> {
  const sources: SourceResult[] = [];
  const facilities: FacilityData[] = [];

  await appendNpi(entry, ctx, facilities, sources);
  await appendCmsHomeHealth(entry, ctx, facilities, sources);

  return {
    facilities,
    dataQuality: buildDataQuality({
      state: entry.key as StateKey,
      adapter: entry.adapter,
      sources,
      now: ctx.now,
    }),
  };
}

async function appendNpi(
  entry: StateEntry,
  ctx: FacilityFetchContext,
  facilities: FacilityData[],
  sources: SourceResult[],
): Promise<void> {
  try {
    const npi = await fetchNpiFacilities(entry.npiState, undefined, ctx.fetchFn);
    facilities.push(...npi);
    sources.push({ kind: 'npi', ok: true, count: npi.length });
  } catch (err) {
    sources.push({
      kind: 'npi',
      ok: false,
      count: 0,
      note: err instanceof Error ? err.message : String(err),
    });
  }
}

async function appendCmsHomeHealth(
  entry: StateEntry,
  ctx: FacilityFetchContext,
  facilities: FacilityData[],
  sources: SourceResult[],
): Promise<void> {
  if (ctx.cmsHomeHealthCsvText == null) return;
  try {
    const records = parseHomeHealthCsv(ctx.cmsHomeHealthCsvText, entry.npiState);
    const geocoded: FacilityData[] = [];
    for (const rec of records) {
      const coords = await geocodeAddress(
        rec.address,
        rec.city,
        rec.state,
        rec.zip,
        ctx.fetchFn,
      );
      if (!coords) continue;
      geocoded.push({
        name: rec.name,
        address: rec.address,
        city: rec.city,
        state: rec.state,
        zip: rec.zip,
        capacity: 0,
        lat: coords.lat,
        lng: coords.lng,
        source: 'cms',
        serviceType: 'home-health',
        phone: rec.phone || undefined,
      });
    }
    facilities.push(...geocoded);
    sources.push({ kind: 'cms-home-health', ok: true, count: geocoded.length });
  } catch (err) {
    sources.push({
      kind: 'cms-home-health',
      ok: false,
      count: 0,
      note: err instanceof Error ? err.message : String(err),
    });
  }
}

/**
 * Manual CSV expected columns (one row per licensed facility):
 *   name, address, city, state, zip, capacity
 * Header row required. Field order via column name match. Missing capacity → 0.
 * Fields may be double-quoted (RFC 4180, single line) so names like
 * "Universal Industries, Inc." survive; `""` inside quotes is a literal quote.
 *
 * Kept deliberately small — Phase 8's adapter onboarding harness can extend
 * the format as new states ship through manual ingest.
 */
interface RawManualRow {
  name: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  capacity: number;
}

function splitCsvLine(line: string): string[] {
  const cols: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      cols.push(field.trim());
      field = '';
    } else {
      field += ch;
    }
  }
  cols.push(field.trim());
  return cols;
}

function parseManualLicensureCsv(csv: string, fallbackState: string): RawManualRow[] {
  const lines = csv.split('\n').map((l) => l.trim()).filter((l) => l.length > 0);
  if (lines.length < 2) return [];

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const idx = (col: string): number => headers.indexOf(col);
  const iName = idx('name');
  const iAddress = idx('address');
  const iCity = idx('city');
  const iState = idx('state');
  const iZip = idx('zip');
  const iCapacity = idx('capacity');

  if (iName < 0 || iAddress < 0 || iCity < 0 || iZip < 0) {
    throw new Error(
      `manual CSV missing required columns (name, address, city, zip): got [${headers.join(', ')}]`,
    );
  }

  const out: RawManualRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const name = cols[iName] ?? '';
    const address = cols[iAddress] ?? '';
    const city = cols[iCity] ?? '';
    if (!name || !address || !city) continue;
    const state = (iState >= 0 ? cols[iState] : fallbackState) || fallbackState;
    const zip = (cols[iZip] ?? '').slice(0, 5);
    const capacityRaw = iCapacity >= 0 ? cols[iCapacity] : '';
    const capacity = parseInt(String(capacityRaw).replace(/[^\d]/g, ''), 10);
    out.push({
      name,
      address,
      city,
      state: state.toUpperCase(),
      zip,
      capacity: isNaN(capacity) ? 0 : capacity,
    });
  }
  return out;
}

async function geocodeManualRecords(
  records: RawManualRow[],
  fetchFn: typeof fetch | undefined,
): Promise<FacilityData[]> {
  const out: FacilityData[] = [];
  for (const r of records) {
    const coords = await geocodeAddress(r.address, r.city, r.state, r.zip, fetchFn);
    if (!coords) continue;
    out.push({
      name: r.name,
      address: r.address,
      city: r.city,
      state: r.state,
      zip: r.zip,
      capacity: r.capacity,
      lat: coords.lat,
      lng: coords.lng,
      source: 'dph',
      serviceType: 'adult-daycare',
    });
  }
  return out;
}

/**
 * Dispatch a state's facility ingestion to the adapter declared on its registry
 * entry. Returns the same shape (`FacilityFetchResult`) for every adapter type
 * so the ingest pipeline is adapter-agnostic.
 */
export async function runFacilityAdapter(
  entry: StateEntry,
  ctx: FacilityFetchContext = {},
): Promise<FacilityFetchResult> {
  switch (entry.adapter) {
    case 'download':
      return downloadAdapter(entry, ctx);
    case 'scrape':
      return scrapeAdapter(entry, ctx);
    case 'manual':
      return manualAdapter(entry, ctx);
    case 'npiOnly':
      return npiOnlyAdapter(entry, ctx);
  }
}
