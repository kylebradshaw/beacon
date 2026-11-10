/**
 * Phase 7 — top-level manifest builder.
 *
 * Reads each state's data-quality manifest from src/assets/data/<key>-data-quality.json
 * and assembles a single top-level manifest.json describing tier, freshness,
 * provenance, and artifact URLs for every state.
 *
 * The frontend reads manifest.json first, then per-state artifacts on demand.
 * The URL fields are the contract — when Phase 3a cron publishes to Azure Blob,
 * URLs flip from `/assets/data/...` to `https://<storage>/...` and the
 * frontend follows automatically. No hardcoded artifact URLs in code.
 *
 * Validation: malformed manifest fails the build (and, in the cron, prevents
 * the `latest` pointer advancing).
 *
 * Invoke:
 *   pnpm build:manifest
 *   pnpm build:manifest --base-url https://beacon.blob.core.windows.net/v/123
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALL_STATE_KEYS, LOADED_STATE_KEYS, STATE_REGISTRY, type StateKey } from './state-registry';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const REPO_ROOT = resolve(__dirname, '..');
const DATA_DIR = resolve(REPO_ROOT, 'src', 'assets', 'data');
const OUTPUT_FILE = resolve(DATA_DIR, 'manifest.json');

const MANIFEST_VERSION = 1;
const DEFAULT_BASE_URL = '/assets/data';

export interface StateManifestEntry {
  state: StateKey;
  /** True when the state is in `LOADED_STATE_KEYS` (published and not disabled). */
  hasArtifacts: boolean;
  tier: 'full' | 'partial' | 'npi-only' | 'unavailable' | 'unknown';
  lastRefresh: string | null;
  warnings: string[];
  urls: {
    tracts: string;
    facilities: string;
    physicians: string;
    dataQuality: string;
  };
}

export interface Manifest {
  version: number;
  generatedAt: string;
  baseUrl: string;
  tiles: { tracts: string };
  states: Record<StateKey, StateManifestEntry>;
}

interface BuildOptions {
  baseUrl: string;
  now: () => Date;
}

function parseBaseUrl(argv: readonly string[]): string {
  const idx = argv.indexOf('--base-url');
  if (idx === -1 || idx + 1 >= argv.length) return DEFAULT_BASE_URL;
  const v = argv[idx + 1] as string;
  return v.replace(/\/+$/, '');
}

function readDataQuality(stateKey: StateKey): { lastRefresh: string | null; tier: StateManifestEntry['tier']; warnings: string[] } {
  const dqPath = resolve(DATA_DIR, STATE_REGISTRY[stateKey].dataQualityFile);
  if (!existsSync(dqPath)) {
    return { lastRefresh: null, tier: 'unknown', warnings: [] };
  }
  const raw = readFileSync(dqPath, 'utf-8');
  const dq = JSON.parse(raw) as { tier: string; lastRefresh: string; warnings?: string[] };
  return {
    lastRefresh: dq.lastRefresh ?? null,
    tier: (dq.tier as StateManifestEntry['tier']) ?? 'unknown',
    warnings: dq.warnings ?? [],
  };
}

export function buildStateEntry(stateKey: StateKey, baseUrl: string): StateManifestEntry {
  const entry = STATE_REGISTRY[stateKey];
  const dq = readDataQuality(stateKey);
  return {
    state: stateKey,
    hasArtifacts: LOADED_STATE_KEYS.includes(stateKey),
    tier: dq.tier,
    lastRefresh: dq.lastRefresh,
    warnings: dq.warnings,
    urls: {
      tracts: `${baseUrl}/${entry.tractFile}`,
      facilities: `${baseUrl}/${entry.facilityFile}`,
      physicians: `${baseUrl}/${entry.physicianFile}`,
      dataQuality: `${baseUrl}/${entry.dataQualityFile}`,
    },
  };
}

export function buildManifest(opts: BuildOptions): Manifest {
  const states = {} as Record<StateKey, StateManifestEntry>;
  for (const k of ALL_STATE_KEYS) {
    states[k] = buildStateEntry(k, opts.baseUrl);
  }
  return {
    version: MANIFEST_VERSION,
    generatedAt: opts.now().toISOString(),
    baseUrl: opts.baseUrl,
    tiles: { tracts: `${opts.baseUrl}/../tiles/tracts.pmtiles` },
    states,
  };
}

export function validateManifest(m: unknown): asserts m is Manifest {
  if (!m || typeof m !== 'object') {
    throw new Error('manifest is not an object');
  }
  const o = m as Record<string, unknown>;
  if (o['version'] !== MANIFEST_VERSION) {
    throw new Error(`manifest version mismatch: expected ${MANIFEST_VERSION}, got ${o['version']}`);
  }
  if (typeof o['generatedAt'] !== 'string' || Number.isNaN(Date.parse(o['generatedAt'] as string))) {
    throw new Error('manifest.generatedAt must be an ISO-8601 timestamp');
  }
  if (typeof o['baseUrl'] !== 'string') {
    throw new Error('manifest.baseUrl must be a string');
  }
  const states = o['states'];
  if (!states || typeof states !== 'object') {
    throw new Error('manifest.states must be an object');
  }
  const stateMap = states as Record<string, unknown>;
  for (const k of ALL_STATE_KEYS) {
    const entry = stateMap[k];
    if (!entry || typeof entry !== 'object') {
      throw new Error(`manifest.states.${k} is missing or malformed`);
    }
    const e = entry as Record<string, unknown>;
    if (e['state'] !== k) {
      throw new Error(`manifest.states.${k}.state mismatch (expected ${k}, got ${String(e['state'])})`);
    }
    const urls = e['urls'];
    if (!urls || typeof urls !== 'object') {
      throw new Error(`manifest.states.${k}.urls is missing`);
    }
    const u = urls as Record<string, unknown>;
    for (const f of ['tracts', 'facilities', 'physicians', 'dataQuality']) {
      if (typeof u[f] !== 'string') {
        throw new Error(`manifest.states.${k}.urls.${f} must be a string`);
      }
    }
  }
}

async function main(): Promise<void> {
  const baseUrl = parseBaseUrl(process.argv);
  console.log('Beacon manifest build');
  console.log('=====================\n');
  console.log(`Base URL: ${baseUrl}`);

  const manifest = buildManifest({ baseUrl, now: () => new Date() });
  validateManifest(manifest);

  writeFileSync(OUTPUT_FILE, JSON.stringify(manifest, null, 2));
  const liveCount = Object.values(manifest.states).filter((s) => s.hasArtifacts).length;
  console.log(`\n  Wrote ${OUTPUT_FILE}`);
  console.log(`  States: ${ALL_STATE_KEYS.length}, with artifacts: ${liveCount}`);
  console.log('\nDone.');
}

const invokedAsScript =
  process.argv[1] !== undefined &&
  fileURLToPath(import.meta.url) === resolve(process.argv[1]);

if (invokedAsScript) {
  main().catch((err) => {
    console.error('Manifest build failed:', err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
