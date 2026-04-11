import { config } from 'dotenv';
import { writeFileSync, readFileSync, mkdirSync, existsSync } from 'fs';
import { resolve } from 'path';
import { fetchCensusData } from './census-fetcher';
import { fetchTractGeometries } from './geometry-fetcher';
import { buildTractGeoJson } from './geojson-builder';
import { fetchFacilities } from './facility-fetcher';
import { buildFacilityGeoJson } from './facility-builder';
import type { FeatureCollection, Polygon, MultiPolygon } from 'geojson';
import type { FlatTractProperties } from './types';

config();

const OUTPUT_DIR = resolve(import.meta.dirname, '..', 'src', 'assets', 'data');
const DPH_EXCEL_PATH = resolve(import.meta.dirname, '..', 'data', 'dph-facilities.xlsx');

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

  if (existsSync(DPH_EXCEL_PATH)) {
    console.log('\n[4/5] Parsing DPH facility Excel + geocoding...');
    const excelBuffer = readFileSync(DPH_EXCEL_PATH);
    const facilities = await fetchFacilities(excelBuffer.buffer as ArrayBuffer);
    console.log(`  Got ${facilities.length} geocoded facilities\n`);

    console.log('[5/5] Building facility GeoJSON with spatial stats...');
    const facilityGeojson = buildFacilityGeoJson(
      facilities,
      tractGeojson as FeatureCollection<Polygon | MultiPolygon, FlatTractProperties>,
    );

    const facilityOutPath = resolve(OUTPUT_DIR, 'ma-facilities.geojson');
    writeFileSync(facilityOutPath, JSON.stringify(facilityGeojson));
    console.log(`\n  Wrote ${facilityGeojson.features.length} features to ${facilityOutPath}`);

    const facilitySizeMb = (Buffer.byteLength(JSON.stringify(facilityGeojson)) / 1_048_576).toFixed(1);
    console.log(`  File size: ${facilitySizeMb} MB`);
  } else {
    console.log(`\nSkipping facility pipeline — DPH Excel not found at ${DPH_EXCEL_PATH}`);
    console.log('Place the MA DPH licensed facility Excel file there and re-run.');
  }

  console.log('\nDone.');
}

main().catch((err) => {
  console.error('Ingestion failed:', err);
  process.exit(1);
});
