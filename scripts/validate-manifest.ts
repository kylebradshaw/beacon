/**
 * Validate a manifest.json against the schema. Used by the cron and the
 * smoke workflow as the gate before advancing the `latest` pointer.
 *
 * Usage:
 *   pnpm tsx scripts/validate-manifest.ts <path-to-manifest.json>
 *
 * Exit code 0 on valid; non-zero with a clear message on malformed.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { validateManifest } from './build-manifest';

function main(): void {
  const path = process.argv[2];
  if (!path) {
    console.error('Usage: validate-manifest.ts <path-to-manifest.json>');
    process.exit(2);
  }
  const raw = readFileSync(resolve(path), 'utf-8');
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    console.error(`Manifest is not valid JSON: ${err instanceof Error ? err.message : err}`);
    process.exit(1);
  }
  try {
    validateManifest(parsed);
    console.log(`OK: ${path}`);
  } catch (err) {
    console.error(`Manifest invalid: ${err instanceof Error ? err.message : err}`);
    process.exit(1);
  }
}

main();
