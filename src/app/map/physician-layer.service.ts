import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import type { Feature, FeatureCollection, Point } from 'geojson';
import { LOADED_STATE_KEYS, STATE_REGISTRY, isStateLoaded, type StateKey } from '../state-registry';

export type GeriatricTaxonomy = '207QG0300X' | '363LG0600X' | '364SG0600X';

export interface PhysicianFeatureProperties {
  npi: string;
  name: string;
  taxonomy: GeriatricTaxonomy;
  practiceName: string | null;
  practiceAddress: string;
  medicareBenes: number | null;
  medicareSuppressed: boolean;
  graduationYear: number | null;
  cmsDataYear: number;
}

export interface PhysicianResultProperties extends PhysicianFeatureProperties {
  distanceMiles: number;
}

export type PhysicianFeature = Feature<Point, PhysicianFeatureProperties>;
export type PhysicianResult = Feature<Point, PhysicianResultProperties>;

const EARTH_RADIUS_MILES = 3958.8;

// Floating-point and Earth-curvature slack for boundary inclusion.
// A feature ~5.005 mi away should still match a 5-mi query.
export const RADIUS_TOLERANCE_MILES = 0.01;

export function haversineMiles(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_MILES * c;
}

/**
 * Pure radius query — no Angular DI, unit-testable in any environment.
 * Returned list is ordered by ascending distance.
 */
export function matchPhysiciansWithinRadius(
  features: PhysicianFeature[],
  centroid: { lat: number; lng: number },
  radiusMiles: number,
): PhysicianResult[] {
  const matches: PhysicianResult[] = [];
  for (const f of features) {
    const [lng, lat] = f.geometry.coordinates;
    const distanceMiles = haversineMiles(centroid.lat, centroid.lng, lat, lng);
    if (distanceMiles <= radiusMiles + RADIUS_TOLERANCE_MILES) {
      matches.push({
        ...f,
        properties: { ...f.properties, distanceMiles },
      });
    }
  }
  matches.sort((a, b) => a.properties.distanceMiles - b.properties.distanceMiles);
  return matches;
}

@Injectable({ providedIn: 'root' })
export class PhysicianLayerService {
  /**
   * `loaded()` flips true once the bootstrap (via `load()`) settles.
   * Subsequent per-state `loadState(key)` calls do not toggle this signal —
   * `findWithinRadius` already returns only features within the queried
   * centroid radius regardless of which states are in the cache.
   */
  readonly loaded = signal(false);
  private readonly loadedStateData = new Map<StateKey, PhysicianFeature[]>();
  private readonly loadStatePromises = new Map<StateKey, Promise<void>>();
  private loadPromise: Promise<void> | null = null;

  constructor(private http: HttpClient) {}

  /**
   * Bootstrap load — fetches the seed states in parallel. Default seed is
   * `LOADED_STATE_KEYS` for back-compat; MapComponent passes `[activeState]`
   * (or `[]`) so first paint fetches only the user's current state. The
   * per-state cache is shared with `loadState(key)`, so loading FL via the
   * picker after bootstrap does not re-fetch any state already seeded.
   * Idempotent at the bootstrap level — subsequent `load()` calls return
   * the same promise regardless of the seed argument.
   */
  load(seedKeys: readonly StateKey[] = LOADED_STATE_KEYS): Promise<void> {
    if (this.loadPromise) return this.loadPromise;

    this.loadPromise = Promise.all(
      seedKeys.map((key) => this.loadStateInternal(key)),
    ).then(() => {
      this.loaded.set(true);
    });

    return this.loadPromise;
  }

  /**
   * Per-state lazy load. Idempotent: repeat calls for the same key return
   * the same promise. States without published artifacts are a no-op so
   * the picker/detector wiring can call this freely.
   */
  loadState(key: StateKey): Promise<void> {
    return this.loadStateInternal(key);
  }

  private loadStateInternal(key: StateKey): Promise<void> {
    const existing = this.loadStatePromises.get(key);
    if (existing) return existing;

    const entry = STATE_REGISTRY[key];
    if (!isStateLoaded(key)) {
      const noop = Promise.resolve();
      this.loadStatePromises.set(key, noop);
      return noop;
    }

    const promise = firstValueFrom(
      this.http.get<FeatureCollection<Point, PhysicianFeatureProperties>>(
        `/assets/data/${entry.physicianFile}`,
      ),
    ).then((collection) => {
      this.loadedStateData.set(key, collection.features);
    });
    this.loadStatePromises.set(key, promise);
    return promise;
  }

  private allFeatures(): PhysicianFeature[] {
    return Array.from(this.loadedStateData.values()).flat();
  }

  findWithinRadius(
    centroid: { lat: number; lng: number },
    radiusMiles: number,
  ): PhysicianResult[] {
    if (!this.loaded()) return [];
    return matchPhysiciansWithinRadius(this.allFeatures(), centroid, radiusMiles);
  }
}
