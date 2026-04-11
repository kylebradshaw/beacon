import { config } from 'dotenv';
import { writeFileSync, readFileSync, mkdirSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
import { fetchCensusData } from './census-fetcher';
import { fetchTractGeometries } from './geometry-fetcher';
import { buildTractGeoJson } from './geojson-builder';
import { fetchFacilities } from './facility-fetcher';
import { fetchNpiFacilities } from './npi-fetcher';
import { buildFacilityGeoJson } from './facility-builder';
import type { FeatureCollection, Polygon, MultiPolygon } from 'geojson';
import type { FlatTractProperties, FacilityData } from './types';

function dedupeFacilities(all: FacilityData[]): FacilityData[] {
  const seen = new Map<string, FacilityData>();
  for (const f of all) {
    const key = `${f.name.toLowerCase().replace(/[^a-z0-9]/g, '')}|${f.zip}`;
    const existing = seen.get(key);
    // Prefer DPH over NPI when both sources name the same facility
    if (!existing || (existing.source === 'npi' && f.source === 'dph')) {
      seen.set(key, f);
    }
  }
  return [...seen.values()];
}

config();

const OUTPUT_DIR = resolve(__dirname, '..', 'src', 'assets', 'data');
const DPH_EXCEL_PATH = resolve(__dirname, '..', 'data', 'dph-facilities.xlsx');

async function main() {
  console.log('Beacon data ingestion pipeline');
  console.log('==============================\n');

  const apiKey = process.env['CENSUS_API_KEY'];
  if (!apiKey) {
    throw new Error('CENSUS_API_KEY environment variable is required. See .env.example');
  }

  console.log('[1/3] Fetching Census ACS tract-level data for MA...');
  const censusData = await fetchCensusData(apiKey);
  console.log(`  Got ${censusData.length} tracts\n`);

  console.log('[2/3] Fetching TIGER/Line tract geometries for MA...');
  const geometries = await fetchTractGeometries();
  console.log('');

  console.log('[3/3] Building tract GeoJSON...');
  const tractGeojson = buildTractGeoJson(censusData, geometries);

  mkdirSync(OUTPUT_DIR, { recursive: true });
  const tractOutPath = resolve(OUTPUT_DIR, 'ma-tracts.geojson');
  writeFileSync(tractOutPath, JSON.stringify(tractGeojson));
  console.log(`\n  Wrote ${tractGeojson.features.length} features to ${tractOutPath}`);

  const tractSizeMb = (Buffer.byteLength(JSON.stringify(tractGeojson)) / 1_048_576).toFixed(1);
  console.log(`  File size: ${tractSizeMb} MB`);

  const allFacilities: FacilityData[] = [];

  if (existsSync(DPH_EXCEL_PATH)) {
    console.log('\n[4/6] Parsing DPH facility Excel + geocoding...');
    const excelBuffer = readFileSync(DPH_EXCEL_PATH);
    const dph = await fetchFacilities(excelBuffer.buffer as ArrayBuffer);
    console.log(`  Got ${dph.length} geocoded DPH facilities`);
    allFacilities.push(...dph);
  } else {
    console.log(`\n[4/6] Skipping DPH Excel — not found at ${DPH_EXCEL_PATH}`);
  }

  console.log('\n[5/6] Fetching NPI Registry facilities...');
  const npi = await fetchNpiFacilities();
  console.log(`  Got ${npi.length} geocoded NPI facilities`);
  allFacilities.push(...npi);

  const merged = dedupeFacilities(allFacilities);
  console.log(
    `  Merged: ${allFacilities.length} raw → ${merged.length} unique (` +
      `${merged.filter((f) => f.source === 'dph').length} DPH, ` +
      `${merged.filter((f) => f.source === 'npi').length} NPI)`,
  );

  console.log('\n[6/6] Building facility GeoJSON with spatial stats...');
  const facilityGeojson = buildFacilityGeoJson(
    merged,
    tractGeojson as FeatureCollection<Polygon | MultiPolygon, FlatTractProperties>,
  );

  const facilityOutPath = resolve(OUTPUT_DIR, 'ma-facilities.geojson');
  writeFileSync(facilityOutPath, JSON.stringify(facilityGeojson));
  console.log(`\n  Wrote ${facilityGeojson.features.length} features to ${facilityOutPath}`);

  const facilitySizeMb = (Buffer.byteLength(JSON.stringify(facilityGeojson)) / 1_048_576).toFixed(2);
  console.log(`  File size: ${facilitySizeMb} MB`);

  console.log('\nDone.');
}

main().catch((err) => {
  console.error('Ingestion failed:', err);
  process.exit(1);
});
