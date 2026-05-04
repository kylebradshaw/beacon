import type { PhysicianResult } from './physician-layer.service';

export type SortDirection = 'asc' | 'desc';
export type RadiusMiles = 5 | 10 | 15;
export type RadiusOption = RadiusMiles | 'beyond';

export const RADIUS_OPTIONS: ReadonlyArray<RadiusOption> = [5, 10, 15, 'beyond'];
export const DEFAULT_RADIUS: RadiusOption = 5;
export const DEFAULT_SORT: SortDirection = 'desc';
export const COLLAPSED_LIMIT = 8;
export const BEYOND_BASE_MILES = 15;
export const BEYOND_EXTRA_CAP = 5;

export function radiusOptionLabel(opt: RadiusOption): string {
  return opt === 'beyond' ? '>15mi' : `${opt}mi`;
}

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
