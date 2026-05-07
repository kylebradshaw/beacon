/**
 * Phase 6 — PMTiles tract build step.
 *
 * Consumes per-state tract GeoJSON from src/assets/data/<key>-tracts.geojson
 * and emits a single PMTiles archive. With no flag, every state whose tract
 * file exists on disk is included — the tile build follows what was actually
 * ingested, not the registry's `hasArtifacts` flag (that flag controls
 * frontend loading, not tile coverage). Tract scoring properties (population,
 * score, demographic breakdowns) bake into tile feature attributes at
 * tile-build time — re-scoring requires a re-tile.
 *
 * Prerequisites (system binaries, NOT installed by pnpm):
 *   - tippecanoe   (brew install tippecanoe)
 *   - tile-join    (bundled with tippecanoe)
 *
 * Output:
 *   - dist/tiles/tracts.pmtiles
 *
 * Invoke:
 *   pnpm tsx scripts/build-tiles.ts
 *   pnpm tsx scripts/build-tiles.ts --states ma,tn   # subset
 *
 * The single-archive shape is intentional: capping first-paint payload
 * regardless of state count is the architectural unlock. Per-state tile
 * archives would re-introduce the per-state-fetch problem we're solving.
 */

import { existsSync, mkdirSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALL_STATE_KEYS, STATE_REGISTRY, type StateKey } from './state-registry';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const REPO_ROOT = resolve(__dirname, '..');
const SOURCE_DIR = resolve(REPO_ROOT, 'src', 'assets', 'data');
const OUTPUT_DIR = resolve(REPO_ROOT, 'dist', 'tiles');
const OUTPUT_FILE = resolve(OUTPUT_DIR, 'tracts.pmtiles');

const MIN_ZOOM = 4;
const MAX_ZOOM = 12;
const LAYER_NAME = 'tracts';

interface BuildOptions {
  states: StateKey[];
}

/**
 * With no `--states` flag, default to every state whose tract GeoJSON exists
 * on disk. The tile build is a function of what was actually ingested, not of
 * the `hasArtifacts` registry flag (which is a frontend concern — whether the
 * UI should try to load a state). Coupling the two caused tiles to silently
 * cover only MA+TN even after other states were ingested.
 */
export function parseStateArg(
  argv: readonly string[] = process.argv,
  sourceDir: string = SOURCE_DIR,
): StateKey[] {
  const idx = argv.indexOf('--states');
  if (idx === -1 || idx + 1 >= argv.length) {
    return ALL_STATE_KEYS.filter((k) =>
      existsSync(resolve(sourceDir, STATE_REGISTRY[k].tractFile)),
    );
  }
  const raw = argv[idx + 1] as string;
  const keys = raw.split(',').map((k) => k.trim()).filter(Boolean);
  for (const k of keys) {
    if (!(k in STATE_REGISTRY)) {
      throw new Error(`Unknown state key: ${k}`);
    }
  }
  return keys as StateKey[];
}

function assertTippecanoeAvailable(): void {
  const probe = spawnSync('tippecanoe', ['--version'], { encoding: 'utf-8' });
  if (probe.error || probe.status !== 0) {
    throw new Error(
      'tippecanoe not found on PATH. Install via:\n' +
        '  macOS:  brew install tippecanoe\n' +
        '  Linux:  https://github.com/felt/tippecanoe#installation\n' +
        'Then re-run this script.',
    );
  }
}

function inputPathsFor(states: StateKey[]): string[] {
  const inputs: string[] = [];
  const missing: StateKey[] = [];
  for (const k of states) {
    const path = resolve(SOURCE_DIR, STATE_REGISTRY[k].tractFile);
    if (existsSync(path)) {
      inputs.push(path);
    } else {
      missing.push(k);
    }
  }
  if (missing.length > 0) {
    console.warn(
      `  Skipping ${missing.length} state(s) without tract artifacts: ${missing
        .map((s) => s.toUpperCase())
        .join(', ')}`,
    );
  }
  if (inputs.length === 0) {
    throw new Error(
      'No tract GeoJSON inputs found. Run `pnpm ingest` first to produce ' +
        '<key>-tracts.geojson under src/assets/data/.',
    );
  }
  return inputs;
}

export function buildTippecanoeArgs(inputs: string[], outputFile: string): string[] {
  return [
    '-o', outputFile,
    '-Z', String(MIN_ZOOM),
    '-z', String(MAX_ZOOM),
    '-l', LAYER_NAME,
    '--coalesce-densest-as-needed',
    '--extend-zooms-if-still-dropping',
    '--no-feature-limit',
    '--no-tile-size-limit',
    '--force',
    ...inputs,
  ];
}

function runTippecanoe(inputs: string[]): void {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  const args = buildTippecanoeArgs(inputs, OUTPUT_FILE);
  console.log(`\n  tippecanoe ${args.join(' ')}\n`);
  const result = spawnSync('tippecanoe', args, { stdio: 'inherit' });
  if (result.status !== 0) {
    throw new Error(`tippecanoe exited with status ${result.status}`);
  }
}

async function main(opts: BuildOptions): Promise<void> {
  console.log('Beacon PMTiles build');
  console.log('====================\n');
  console.log(`States: ${opts.states.map((s) => s.toUpperCase()).join(', ')}`);

  assertTippecanoeAvailable();
  const inputs = inputPathsFor(opts.states);
  console.log(`Inputs: ${inputs.length} state tract file(s)`);

  runTippecanoe(inputs);

  const sizeMb = (statSync(OUTPUT_FILE).size / 1_048_576).toFixed(2);
  console.log(`\n  Wrote ${OUTPUT_FILE} (${sizeMb} MB)`);
  console.log('\nDone.');
}

const invokedAsScript =
  process.argv[1] !== undefined &&
  fileURLToPath(import.meta.url) === resolve(process.argv[1]);

if (invokedAsScript) {
  main({ states: parseStateArg() }).catch((err) => {
    console.error('Tile build failed:', err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
