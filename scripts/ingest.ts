/**
 * Beacon data ingestion pipeline.
 * Run: npx tsx scripts/ingest.ts
 */

async function main() {
  console.log('Beacon data ingestion pipeline');
  console.log('------------------------------');
  console.log('No data sources configured yet. This is a placeholder.');
  console.log('Future steps:');
  console.log('  1. Fetch Census ACS tract-level data for MA');
  console.log('  2. Fetch MA DPH licensed facility data');
  console.log('  3. Join to TIGER/Line geometries');
  console.log('  4. Output GeoJSON to src/assets/data/');
}

main().catch((err) => {
  console.error('Ingestion failed:', err);
  process.exit(1);
});
