import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { buildTippecanoeArgs, parseStateArg } from '../build-tiles';
import { STATE_REGISTRY } from '../state-registry';

describe('parseStateArg', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = mkdtempSync(resolve(tmpdir(), 'beacon-tiles-'));
  });

  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true });
  });

  it('defaults to loaded states whose tract GeoJSON exists on disk', () => {
    writeFileSync(resolve(tmpDir, STATE_REGISTRY.ma.tractFile), '{}');
    writeFileSync(resolve(tmpDir, STATE_REGISTRY.oh.tractFile), '{}');
    writeFileSync(resolve(tmpDir, STATE_REGISTRY.tn.tractFile), '{}');
    writeFileSync(resolve(tmpDir, STATE_REGISTRY.fl.tractFile), '{}');
    expect(parseStateArg(['node', 'build-tiles.ts'], tmpDir).sort()).toEqual(['ma', 'oh']);
  });

  it('skips a loaded state with no tract GeoJSON on disk', () => {
    writeFileSync(resolve(tmpDir, STATE_REGISTRY.ma.tractFile), '{}');
    expect(parseStateArg(['node', 'build-tiles.ts'], tmpDir)).toEqual(['ma']);
  });

  it('returns an empty list when no tract files are present', () => {
    expect(parseStateArg(['node', 'build-tiles.ts'], tmpDir)).toEqual([]);
  });

  it('parses --states comma-separated keys, including disabled states', () => {
    expect(parseStateArg(['node', 'build-tiles.ts', '--states', 'ma,tn'])).toEqual(['ma', 'tn']);
  });

  it('trims whitespace inside the --states value', () => {
    expect(parseStateArg(['node', 'build-tiles.ts', '--states', ' ma , tn '])).toEqual([
      'ma',
      'tn',
    ]);
  });

  it('throws on unknown state keys', () => {
    expect(() => parseStateArg(['node', 'build-tiles.ts', '--states', 'zz'])).toThrow(/Unknown state key/);
  });
});

describe('buildTippecanoeArgs', () => {
  const INPUTS = ['/tmp/ma-tracts.geojson', '/tmp/tn-tracts.geojson'];
  const OUTPUT = '/tmp/tracts.pmtiles';

  it('writes to the supplied output path', () => {
    const args = buildTippecanoeArgs(INPUTS, OUTPUT);
    const oIdx = args.indexOf('-o');
    expect(args[oIdx + 1]).toBe(OUTPUT);
  });

  it('names the layer "tracts" so the frontend Mapbox style spec can target it', () => {
    const args = buildTippecanoeArgs(INPUTS, OUTPUT);
    const lIdx = args.indexOf('-l');
    expect(args[lIdx + 1]).toBe('tracts');
  });

  it('appends every input file at the tail of the argv', () => {
    const args = buildTippecanoeArgs(INPUTS, OUTPUT);
    expect(args.slice(-INPUTS.length)).toEqual(INPUTS);
  });

  it('uses --force so the build is repeatable without manual cleanup', () => {
    const args = buildTippecanoeArgs(INPUTS, OUTPUT);
    expect(args).toContain('--force');
  });

  it('passes a sensible zoom range (4-12)', () => {
    const args = buildTippecanoeArgs(INPUTS, OUTPUT);
    const zMin = args[args.indexOf('-Z') + 1];
    const zMax = args[args.indexOf('-z') + 1];
    expect(Number(zMin)).toBeLessThan(Number(zMax));
    expect(Number(zMin)).toBeGreaterThanOrEqual(0);
    expect(Number(zMax)).toBeLessThanOrEqual(15);
  });

  it('disables tile size limits (tract polygons are large)', () => {
    const args = buildTippecanoeArgs(INPUTS, OUTPUT);
    expect(args).toContain('--no-tile-size-limit');
    expect(args).toContain('--no-feature-limit');
  });
});
