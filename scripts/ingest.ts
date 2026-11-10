import { config } from 'dotenv';
import { writeFileSync, readFileSync, mkdirSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

// Configure proxy for Node.js fetch if HTTP(S)_PROXY is set
function configureProxy(): void {
  const proxy = process.env['HTTPS_PROXY'] || process.env['HTTP_PROXY'] || process.env['https_proxy'] || process.env['http_proxy'];
  if (proxy) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { ProxyAgent, setGlobalDispatcher } = require('undici');
      setGlobalDispatcher(new ProxyAgent(proxy));
    } catch {
      // undici not available — proxy won't be configured
    }
  }
}
configureProxy();

const __dirname = dirname(fileURLToPath(import.meta.url));
import { fetchCensusData } from './census-fetcher';
import { fetchTractGeometries } from './geometry-fetcher';
import { buildTractGeoJson } from './geojson-builder';
import { buildFacilityGeoJson } from './facility-builder';
import { fetchPhysiciansGeoJson } from './physician-fetcher';
import { loadUtilizationRates } from './utilization-rate-loader';
import { estimateUtilization } from './utilization-estimator';
import type { UtilizationEstimate } from './utilization-estimator';
import { STATE_REGISTRY, ALL_STATE_KEYS, LOADED_STATE_KEYS } from './state-registry';
import { BEACON_CONFIG } from '../src/app/beacon.config';
import type { StateKey } from './state-registry';
import { runFacilityAdapter } from './facility-fetcher-adapter';
import { buildUnavailableDataQuality, type DataQuality } from './data-quality';
import { enableGeocodeCache, flushGeocodeCache } from './geocode-cache';
import type { FeatureCollection, Polygon, MultiPolygon } from 'geojson';
import type { FlatTractProperties, FacilityData, CensusTractData } from './types';

function dedupeFacilities(all: FacilityData[]): FacilityData[] {
  const seen = new Map<string, FacilityData>();
  for (const f of all) {
    const key = `${f.name.toLowerCase().replace(/[^a-z0-9]/g, '')}|${f.zip}`;
    const existing = seen.get(key);
    if (!existing || (existing.source === 'npi' && f.source === 'dph')) {
      seen.set(key, f);
    }
  }
  return [...seen.values()];
}

config();

const OUTPUT_DIR = resolve(__dirname, '..', 'src', 'assets', 'data');
const DPH_EXCEL_PATH = resolve(__dirname, '..', 'data', 'dph-facilities.xlsx');
const CMS_PUF_PATH = resolve(__dirname, '..', 'data', 'cms-geographic-variation-state-county.csv');
const CMS_HH_PATH = resolve(__dirname, '..', 'data', 'cms-home-health-providers.csv');
const GEOCODE_CACHE_PATH = resolve(__dirname, '..', 'data', 'geocode-cache.json');
const CMS_PHYSICIAN_PUF_PATH = resolve(
  __dirname,
  '..',
  'data',
  'cms-medicare-physician-by-provider.csv',
);
const CMS_DOCTORS_CLINICIANS_PATH = resolve(
  __dirname,
  '..',
  'data',
  'cms-doctors-and-clinicians.csv',
);
const MANUAL_CSV_DIR = resolve(__dirname, '..', 'data', 'manual-licensure');
const manualCsvPath = (stateKey: string): string => resolve(MANUAL_CSV_DIR, `${stateKey}.csv`);

/**
 * Licensure-backed adapters (`download`, `manual`) only reach the `full` tier
 * with their state list. Returns an actionable message when that input is
 * missing, or null when ingest can proceed.
 */
export function missingLicensureSourceError(
  entry: { key: string; adapter: string },
  ctx: { dphExcel: ArrayBuffer | null; manualCsvText: string | null },
): string | null {
  if (entry.adapter === 'download' && ctx.dphExcel == null) {
    return entry.key === 'ma'
      ? `DPH Excel not found at ${DPH_EXCEL_PATH}\n` +
          `  Download "Adult Day Health" facilities from:\n` +
          `    https://www.mass.gov/info-details/find-information-about-licensed-or-certified-health-care-facilities\n` +
          `  and save the Excel file to that path.`
      : `The download adapter has no licensure source wired for ${entry.key.toUpperCase()}.`;
  }
  if (entry.adapter === 'manual' && ctx.manualCsvText == null) {
    return `Manual licensure CSV not found at ${manualCsvPath(entry.key)}\n` +
      `  Expected columns: name,address,city,state,zip,capacity (see docs/DATA.md).`;
  }
  return null;
}

/**
 * Explicitly requested states that `BEACON_CONFIG.states.disabled` switches
 * off still ingest (so hidden artifacts can be refreshed); warn so nobody
 * expects them on the map.
 */
export function disabledStateWarnings(
  states: readonly StateKey[],
  disabled: readonly string[] = BEACON_CONFIG.states.disabled,
): string[] {
  return states
    .filter((k) => disabled.includes(k))
    .map(
      (k) =>
        `Warning: ${k.toUpperCase()} is disabled in src/app/beacon.config.ts (states.disabled). ` +
        `Its artifacts will refresh but stay off the map until it is re-enabled.`,
    );
}

// CMS Medicare Physician & Other Practitioners "by Provider" PUF is one CSV
// per calendar year and the file itself has no Year column. Bump when refreshing.
const CMS_PHYSICIAN_PUF_YEAR = 2023;

/**
 * Parse `--state X` (single) or `--states a,b,c` (comma-separated). Both
 * forms are supported; `--states` wins when both are present. With no flag,
 * default to `LOADED_STATE_KEYS` (states with published artifacts).
 */
export function parseStateArg(argv: readonly string[] = process.argv): StateKey[] {
  const multiIdx = argv.indexOf('--states');
  if (multiIdx !== -1 && multiIdx + 1 < argv.length) {
    const raw = argv[multiIdx + 1] as string;
    const vals = raw.split(',').map((s) => s.trim()).filter(Boolean);
    if (vals.length === 0) {
      throw new Error(`--states value is empty. Example: --states ma,tn`);
    }
    for (const v of vals) {
      if (!(v in STATE_REGISTRY)) {
        throw new Error(`Unknown state key "${v}". Valid: ${ALL_STATE_KEYS.join(', ')}`);
      }
    }
    return vals as StateKey[];
  }

  const idx = argv.indexOf('--state');
  if (idx === -1 || idx + 1 >= argv.length) return LOADED_STATE_KEYS;
  const val = argv[idx + 1] as string;
  if (!(val in STATE_REGISTRY)) {
    throw new Error(`Unknown state key "${val}". Valid: ${ALL_STATE_KEYS.join(', ')}`);
  }
  return [val as StateKey];
}

function buildEstimates(
  censusData: CensusTractData[],
  stateFips: string,
): Map<string, UtilizationEstimate> {
  const estimates = new Map<string, UtilizationEstimate>();

  if (!existsSync(CMS_PUF_PATH)) {
    console.warn(`  CMS PUF not found at ${CMS_PUF_PATH} — homecare estimates will be null`);
    return estimates;
  }

  const countyRates = loadUtilizationRates(CMS_PUF_PATH, stateFips);
  console.log(`  Loaded ${countyRates.size} county utilization rates`);

  for (const tract of censusData) {
    const countyFips = tract.geoid.substring(0, 5);
    const est = estimateUtilization(
      {
        pop65plus: tract.age.pop65plus,
        pop65plusWithDisability: tract.age.pop65plusWithDisability,
        countyFips,
      },
      countyRates,
    );
    estimates.set(tract.geoid, est);
  }

  return estimates;
}

function loadAdapterContext(entry: ReturnType<typeof entryFor>) {
  const ctx: {
    dphExcel: ArrayBuffer | null;
    manualCsvText: string | null;
    cmsHomeHealthCsvText: string | null;
  } = { dphExcel: null, manualCsvText: null, cmsHomeHealthCsvText: null };

  if (entry.adapter === 'download') {
    if (entry.key === 'ma' && existsSync(DPH_EXCEL_PATH)) {
      const buf = readFileSync(DPH_EXCEL_PATH);
      ctx.dphExcel = buf.buffer.slice(
        buf.byteOffset,
        buf.byteOffset + buf.byteLength,
      ) as ArrayBuffer;
    }
  }
  if (entry.adapter === 'manual') {
    const manualPath = manualCsvPath(entry.key);
    if (existsSync(manualPath)) {
      ctx.manualCsvText = readFileSync(manualPath, 'utf-8');
    }
  }
  if (existsSync(CMS_HH_PATH)) {
    ctx.cmsHomeHealthCsvText = readFileSync(CMS_HH_PATH, 'utf-8');
  }
  return ctx;
}

function entryFor(stateKey: StateKey) {
  return STATE_REGISTRY[stateKey];
}

function writeDataQuality(stateKey: StateKey, dq: DataQuality): void {
  const entry = STATE_REGISTRY[stateKey];
  const out = resolve(OUTPUT_DIR, entry.dataQualityFile);
  writeFileSync(out, JSON.stringify(dq, null, 2));
  console.log(
    `  Wrote data-quality manifest (tier=${dq.tier}, ${dq.sources.length} source(s)) to ${out}`,
  );
}

async function ingestState(stateKey: StateKey, apiKey: string): Promise<void> {
  const entry = STATE_REGISTRY[stateKey];
  console.log(`\n=== ${entry.name} (${stateKey.toUpperCase()}, FIPS ${entry.fips}) ===\n`);

  console.log('[1/4] Fetching Census ACS tract-level data...');
  const censusData = await fetchCensusData(apiKey, entry.fips);
  console.log(`  Got ${censusData.length} tracts\n`);

  console.log('[2/4] Fetching TIGER/Line tract geometries...');
  const geometries = await fetchTractGeometries(entry.fips);
  console.log('');

  console.log('[3/4] Computing homecare utilization estimates...');
  const estimates = buildEstimates(censusData, entry.fips);
  console.log(`  Computed estimates for ${estimates.size} tracts\n`);

  console.log('[4/4] Building tract GeoJSON...');
  const tractGeojson = buildTractGeoJson(censusData, geometries, estimates);

  mkdirSync(OUTPUT_DIR, { recursive: true });
  const tractOutPath = resolve(OUTPUT_DIR, entry.tractFile);
  writeFileSync(tractOutPath, JSON.stringify(tractGeojson));
  console.log(`\n  Wrote ${tractGeojson.features.length} features to ${tractOutPath}`);

  const tractSizeMb = (Buffer.byteLength(JSON.stringify(tractGeojson)) / 1_048_576).toFixed(1);
  console.log(`  File size: ${tractSizeMb} MB`);

  console.log(`\n[5/8] Fetching facilities via "${entry.adapter}" adapter...`);
  const adapterCtx = loadAdapterContext(entry);

  // A licensure-backed state without its list would silently ship as NPI-only.
  // Fail loudly instead, unless BEACON_ALLOW_NPI_ONLY=1.
  const missingSource = missingLicensureSourceError(entry, adapterCtx);
  if (missingSource && process.env['BEACON_ALLOW_NPI_ONLY'] !== '1') {
    console.error(
      `\n[5/8] ERROR: ${missingSource}\n` +
        `\n` +
        `  The NPI Registry does not publish licensed capacity or an authoritative\n` +
        `  facility list. Without the state list, every facility's capacity will be 0\n` +
        `  and the site feasibility calculator will be meaningless.\n` +
        `\n` +
        `  To proceed NPI-only anyway (not recommended), rerun with BEACON_ALLOW_NPI_ONLY=1.\n`,
    );
    throw new Error(`Licensure source missing for ${stateKey.toUpperCase()} ${entry.adapter} adapter`);
  }

  const adapterResult = await runFacilityAdapter(entry, adapterCtx);
  const allFacilities = adapterResult.facilities;

  for (const src of adapterResult.dataQuality.sources) {
    const status = src.ok ? 'ok' : 'failed';
    const note = src.note ? ` — ${src.note}` : '';
    console.log(`  [${src.kind}] ${status}, ${src.count} facilities${note}`);
  }

  const merged = dedupeFacilities(allFacilities);
  const adcCount = merged.filter((f) => f.serviceType === 'adult-daycare').length;
  const hhCount = merged.filter((f) => f.serviceType === 'home-health').length;
  console.log(
    `  Merged: ${allFacilities.length} raw → ${merged.length} unique (` +
      `${adcCount} adult-daycare, ${hhCount} home-health, ` +
      `${merged.filter((f) => f.source === 'dph').length} DPH, ` +
      `${merged.filter((f) => f.source === 'npi').length} NPI, ` +
      `${merged.filter((f) => f.source === 'cms').length} CMS)`,
  );

  console.log('\n[8/8] Building facility GeoJSON with spatial stats...');
  const facilityGeojson = buildFacilityGeoJson(
    merged,
    tractGeojson as FeatureCollection<Polygon | MultiPolygon, FlatTractProperties>,
  );

  const facilityOutPath = resolve(OUTPUT_DIR, entry.facilityFile);
  writeFileSync(facilityOutPath, JSON.stringify(facilityGeojson));
  console.log(`\n  Wrote ${facilityGeojson.features.length} features to ${facilityOutPath}`);

  const facilitySizeMb = (Buffer.byteLength(JSON.stringify(facilityGeojson)) / 1_048_576).toFixed(2);
  console.log(`  File size: ${facilitySizeMb} MB`);

  console.log('\n[9/9] Fetching geriatric physicians (NPPES + CMS join)...');
  const physicianGeojson = await fetchPhysiciansGeoJson({
    stateCode: entry.npiState,
    medicarePufPath: existsSync(CMS_PHYSICIAN_PUF_PATH)
      ? CMS_PHYSICIAN_PUF_PATH
      : undefined,
    doctorsCliniciansPath: existsSync(CMS_DOCTORS_CLINICIANS_PATH)
      ? CMS_DOCTORS_CLINICIANS_PATH
      : undefined,
    cmsDataYear: CMS_PHYSICIAN_PUF_YEAR,
  });
  const physicianOutPath = resolve(OUTPUT_DIR, entry.physicianFile);
  writeFileSync(physicianOutPath, JSON.stringify(physicianGeojson));
  console.log(
    `\n  Wrote ${physicianGeojson.features.length} physician features to ${physicianOutPath}`,
  );
  const physicianSizeKb = (
    Buffer.byteLength(JSON.stringify(physicianGeojson)) / 1024
  ).toFixed(1);
  console.log(`  File size: ${physicianSizeKb} KB`);

  console.log('\n[+] Writing data-quality manifest...');
  writeDataQuality(stateKey, adapterResult.dataQuality);
}

async function main() {
  console.log('Beacon data ingestion pipeline');
  console.log('==============================\n');

  const apiKey = process.env['CENSUS_API_KEY'];
  if (!apiKey) {
    throw new Error('CENSUS_API_KEY environment variable is required. See .env.example');
  }

  const states = parseStateArg();
  console.log(`States to ingest: ${states.map((s) => s.toUpperCase()).join(', ')}`);
  for (const warning of disabledStateWarnings(states)) console.warn(warning);

  enableGeocodeCache(GEOCODE_CACHE_PATH);

  const failures: Array<{ state: StateKey; error: unknown }> = [];

  for (const stateKey of states) {
    try {
      await ingestState(stateKey, apiKey);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`\n!! ${stateKey.toUpperCase()} ingest failed: ${message}`);
      failures.push({ state: stateKey, error: err });

      // Emit an `unavailable` data-quality manifest so downstream consumers
      // (manifest builder, frontend Phase 5 badges) see a documented failure
      // rather than a missing file.
      mkdirSync(OUTPUT_DIR, { recursive: true });
      const dq = buildUnavailableDataQuality({
        state: stateKey,
        adapter: STATE_REGISTRY[stateKey].adapter,
        reason: `Ingest threw: ${message}`,
      });
      try {
        writeDataQuality(stateKey, dq);
      } catch (writeErr) {
        console.error(`  (also failed to write fallback data-quality.json: ${writeErr})`);
      }
    }
  }

  flushGeocodeCache();

  if (failures.length > 0) {
    console.error(
      `\n${failures.length} state(s) failed but pipeline continued: ` +
        failures.map((f) => f.state.toUpperCase()).join(', '),
    );
    console.log('\nDone (with errors).');
    process.exit(1);
  }

  console.log('\nDone.');
}

// Only auto-run when invoked directly (e.g. `pnpm ingest`). Importing this
// module from tests should not start ingestion.
const invokedAsScript =
  process.argv[1] !== undefined &&
  fileURLToPath(import.meta.url) === resolve(process.argv[1]);

if (invokedAsScript) {
  main().catch((err) => {
    console.error('Ingestion failed:', err);
    process.exit(1);
  });
}
