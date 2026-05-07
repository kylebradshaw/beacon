import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom, forkJoin } from 'rxjs';
import type { Feature, FeatureCollection, Point } from 'geojson';
import { LOADED_STATE_KEYS, STATE_REGISTRY } from '../state-registry';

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
  readonly loaded = signal(false);
  private features: PhysicianFeature[] = [];
  private loadPromise: Promise<void> | null = null;

  constructor(private http: HttpClient) {}

  load(): Promise<void> {
    if (this.loadPromise) return this.loadPromise;

    if (LOADED_STATE_KEYS.length === 0) {
      this.features = [];
      this.loaded.set(true);
      this.loadPromise = Promise.resolve();
      return this.loadPromise;
    }

    const requests = LOADED_STATE_KEYS.map((key) =>
      this.http.get<FeatureCollection<Point, PhysicianFeatureProperties>>(
        `/assets/data/${STATE_REGISTRY[key].physicianFile}`,
      ),
    );

    this.loadPromise = firstValueFrom(forkJoin(requests)).then((collections) => {
      this.features = collections.flatMap((c) => c.features);
      this.loaded.set(true);
    });

    return this.loadPromise;
  }

  findWithinRadius(
    centroid: { lat: number; lng: number },
    radiusMiles: number,
  ): PhysicianResult[] {
    if (!this.loaded()) return [];
    return matchPhysiciansWithinRadius(this.features, centroid, radiusMiles);
  }
}
