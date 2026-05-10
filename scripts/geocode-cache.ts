import { existsSync, readFileSync, renameSync, writeFileSync } from 'fs';

export type GeocodeResult = { lat: number; lng: number } | null;

let cachePath: string | null = null;
let cache: Map<string, GeocodeResult> = new Map();
let dirty = false;
let hits = 0;
let misses = 0;

export function cacheKey(
  address: string,
  city: string,
  state: string,
  zip: string,
): string {
  const norm = (s: string) => (s ?? '').trim().toUpperCase().replace(/\s+/g, ' ');
  return `${norm(address)}|${norm(city)}|${norm(state)}|${norm(zip)}`;
}

export function enableGeocodeCache(path: string): void {
  cachePath = path;
  cache = new Map();
  dirty = false;
  hits = 0;
  misses = 0;
  if (existsSync(path)) {
    const raw = JSON.parse(readFileSync(path, 'utf-8')) as Record<string, GeocodeResult>;
    for (const [k, v] of Object.entries(raw)) cache.set(k, v);
  }
}

export function getCached(
  address: string,
  city: string,
  state: string,
  zip: string,
): { hit: boolean; value: GeocodeResult } {
  if (!cachePath) return { hit: false, value: null };
  const k = cacheKey(address, city, state, zip);
  if (cache.has(k)) {
    hits++;
    return { hit: true, value: cache.get(k) ?? null };
  }
  return { hit: false, value: null };
}

export function setCached(
  address: string,
  city: string,
  state: string,
  zip: string,
  value: GeocodeResult,
): void {
  if (!cachePath) return;
  cache.set(cacheKey(address, city, state, zip), value);
  dirty = true;
  misses++;
}

export function flushGeocodeCache(): void {
  if (!cachePath) return;
  console.log(
    `  Geocode cache: ${hits} hits, ${misses} misses, ${cache.size} entries`,
  );
  if (!dirty) return;
  const obj: Record<string, GeocodeResult> = {};
  for (const k of [...cache.keys()].sort()) obj[k] = cache.get(k) ?? null;
  const tmp = `${cachePath}.tmp`;
  writeFileSync(tmp, JSON.stringify(obj, null, 2) + '\n');
  renameSync(tmp, cachePath);
  dirty = false;
}
