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
import { fetchFacilities } from './facility-fetcher';
import { fetchNpiFacilities } from './npi-fetcher';
import { buildFacilityGeoJson } from './facility-builder';
import { fetchHomeHealthFacilities } from './home-health-fetcher';
import { fetchPhysiciansGeoJson } from './physician-fetcher';
import { loadUtilizationRates } from './utilization-rate-loader';
import { estimateUtilization } from './utilization-estimator';
import type { UtilizationEstimate } from './utilization-estimator';
import { STATE_REGISTRY, ALL_STATE_KEYS, LOADED_STATE_KEYS } from './state-registry';
import type { StateKey } from './state-registry';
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

// CMS Medicare Physician & Other Practitioners "by Provider" PUF is one CSV
// per calendar year and the file itself has no Year column. Bump when refreshing.
const CMS_PHYSICIAN_PUF_YEAR = 2023;

function parseStateArg(): StateKey[] {
  const idx = process.argv.indexOf('--state');
  if (idx === -1 || idx + 1 >= process.argv.length) return LOADED_STATE_KEYS;
  const val = process.argv[idx + 1] as string;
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

  const allFacilities: FacilityData[] = [];

  // DPH Excel is MA-only
  if (stateKey === 'ma') {
    if (existsSync(DPH_EXCEL_PATH)) {
      console.log('\n[5/7] Parsing DPH facility Excel + geocoding...');
      const excelBuffer = readFileSync(DPH_EXCEL_PATH);
      const dph = await fetchFacilities(excelBuffer.buffer as ArrayBuffer);
      console.log(`  Got ${dph.length} geocoded DPH facilities`);
      allFacilities.push(...dph);
    } else if (process.env['BEACON_ALLOW_NPI_ONLY'] === '1') {
      console.warn(
        `\n[5/7] WARNING: DPH Excel not found at ${DPH_EXCEL_PATH}. ` +
          `Proceeding NPI-only because BEACON_ALLOW_NPI_ONLY=1 is set. ` +
          `Facility capacity will be 0 for every record.`,
      );
    } else {
      console.error(
        `\n[5/7] ERROR: DPH Excel not found at ${DPH_EXCEL_PATH}\n` +
          `\n` +
          `  The NPI Registry does not publish licensed capacity. Without the DPH list,\n` +
          `  every facility's capacity will be 0 and the site feasibility calculator will\n` +
          `  be meaningless.\n` +
          `\n` +
          `  Download "Adult Day Health" facilities from:\n` +
          `    https://www.mass.gov/info-details/find-information-about-licensed-or-certified-health-care-facilities\n` +
          `  and save the Excel file to:\n` +
          `    ${DPH_EXCEL_PATH}\n` +
          `\n` +
          `  To proceed NPI-only anyway (not recommended), rerun with BEACON_ALLOW_NPI_ONLY=1.\n`,
      );
      process.exit(1);
    }
  }

  console.log('\n[6/8] Fetching NPI Registry facilities...');
  const npi = await fetchNpiFacilities(entry.npiState);
  console.log(`  Got ${npi.length} geocoded NPI facilities`);
  allFacilities.push(...npi);

  if (existsSync(CMS_HH_PATH)) {
    console.log('\n[7/8] Fetching CMS Home Health agency facilities...');
    const hh = await fetchHomeHealthFacilities(CMS_HH_PATH, entry.npiState);
    console.log(`  Got ${hh.length} geocoded home health facilities`);
    allFacilities.push(...hh);
  } else {
    console.warn(`\n[7/8] CMS Home Health CSV not found at ${CMS_HH_PATH} — skipping`);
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

  for (const stateKey of states) {
    await ingestState(stateKey, apiKey);
  }

  console.log('\nDone.');
}

main().catch((err) => {
  console.error('Ingestion failed:', err);
  process.exit(1);
});
