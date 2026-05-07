import { LOADED_STATE_KEYS, STATE_REGISTRY, type StateEntry, type StateKey } from '../state-registry';

export interface BoundsLngLat {
  /** [west, south] */
  sw: [number, number];
  /** [east, north] */
  ne: [number, number];
}

/**
 * Continental US fallback bounds, used when no states have published artifacts
 * (or — future — when geolocation is unavailable). AK and HI are intentionally
 * excluded so the fallback frames the lower 48 at a useful zoom.
 */
export const USA_FALLBACK_BOUNDS: BoundsLngLat = {
  sw: [-125.0, 24.5],
  ne: [-66.9, 49.5],
};

export function unionBounds(entries: StateEntry[]): BoundsLngLat | null {
  if (entries.length === 0) return null;
  let west = Number.POSITIVE_INFINITY;
  let south = Number.POSITIVE_INFINITY;
  let east = Number.NEGATIVE_INFINITY;
  let north = Number.NEGATIVE_INFINITY;
  for (const e of entries) {
    if (e.bounds.west < west) west = e.bounds.west;
    if (e.bounds.south < south) south = e.bounds.south;
    if (e.bounds.east > east) east = e.bounds.east;
    if (e.bounds.north > north) north = e.bounds.north;
  }
  return { sw: [west, south], ne: [east, north] };
}

/**
 * Compute the default map view bounds: union of the bounds of every state
 * with published artifacts; USA fallback when nothing is loaded. Pure helper
 * so it's exercised by unit tests without a real Mapbox instance.
 */
export function computeDefaultBounds(loadedKeys: StateKey[] = LOADED_STATE_KEYS): BoundsLngLat {
  const entries = loadedKeys.map((k) => STATE_REGISTRY[k]);
  return unionBounds(entries) ?? USA_FALLBACK_BOUNDS;
}
