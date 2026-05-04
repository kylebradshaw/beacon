import type { PhysicianResult } from './physician-layer.service';

export type SortDirection = 'asc' | 'desc';
export type RadiusMiles = 3 | 5 | 10;

export const RADIUS_OPTIONS: ReadonlyArray<RadiusMiles> = [3, 5, 10];
export const DEFAULT_RADIUS: RadiusMiles = 5;
export const DEFAULT_SORT: SortDirection = 'desc';
export const COLLAPSED_LIMIT = 8;

/**
 * Sort by Medicare beneficiary count. Suppressed/null counts always sink to
 * the bottom regardless of direction — they aren't comparable to numeric
 * panels and shouldn't pollute the top of either order.
 *
 * Ties (and the null bucket) break by ascending distance from centroid so the
 * order stays stable and the closest provider always wins a tie.
 */
export function sortProviders(
  providers: ReadonlyArray<PhysicianResult>,
  direction: SortDirection,
): PhysicianResult[] {
  const copy = [...providers];
  copy.sort((a, b) => {
    const ab = a.properties.medicareBenes;
    const bb = b.properties.medicareBenes;
    if (ab === null && bb === null) {
      return a.properties.distanceMiles - b.properties.distanceMiles;
    }
    if (ab === null) return 1;
    if (bb === null) return -1;
    const cmp = direction === 'asc' ? ab - bb : bb - ab;
    if (cmp !== 0) return cmp;
    return a.properties.distanceMiles - b.properties.distanceMiles;
  });
  return copy;
}

export function topN<T>(items: ReadonlyArray<T>, n: number): T[] {
  return items.slice(0, n);
}
