import { config } from 'dotenv';
import { writeFileSync, mkdirSync } from 'fs';
import { resolve } from 'path';
import { fetchCensusData } from './census-fetcher';
import { fetchTractGeometries } from './geometry-fetcher';
import { buildTractGeoJson } from './geojson-builder';

config();

const OUTPUT_DIR = resolve(import.meta.dirname, '..', 'src', 'assets', 'data');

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

  console.log('[3/3] Building GeoJSON...');
  const geojson = buildTractGeoJson(censusData, geometries);

  mkdirSync(OUTPUT_DIR, { recursive: true });
  const outPath = resolve(OUTPUT_DIR, 'ma-tracts.geojson');
  writeFileSync(outPath, JSON.stringify(geojson));
  console.log(`\n  Wrote ${geojson.features.length} features to ${outPath}`);

  const sizeMb = (Buffer.byteLength(JSON.stringify(geojson)) / 1_048_576).toFixed(1);
  console.log(`  File size: ${sizeMb} MB`);
  console.log('\nDone.');
}

main().catch((err) => {
  console.error('Ingestion failed:', err);
  process.exit(1);
});
