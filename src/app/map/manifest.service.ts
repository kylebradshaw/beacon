import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { STATE_REGISTRY, type StateKey } from '../state-registry';

/**
 * Frontend mirror of the top-level manifest produced by
 * `scripts/build-manifest.ts`. Drift between the two type definitions is
 * intentional only when the on-disk shape changes.
 *
 * Phase 7 contract: the frontend reads `manifest.json` once on first use
 * and routes per-state artifact URLs through it. When Phase 3a's cron is
 * live, the manifest URLs flip from `/assets/data/...` to Blob URLs
 * automatically — no code change in the frontend.
 */
export type ManifestTier = 'full' | 'partial' | 'npi-only' | 'unavailable' | 'unknown';

export interface ManifestStateUrls {
  tracts: string;
  facilities: string;
  physicians: string;
  dataQuality: string;
}

export interface ManifestStateEntry {
  state: StateKey;
  hasArtifacts: boolean;
  tier: ManifestTier;
  lastRefresh: string | null;
  warnings: string[];
  urls: ManifestStateUrls;
}

export interface Manifest {
  version: number;
  generatedAt: string;
  baseUrl: string;
  tiles: { tracts: string };
  states: Record<StateKey, ManifestStateEntry>;
}

const MANIFEST_URL = '/assets/data/manifest.json';
const FALLBACK_BASE = '/assets/data';

/**
 * Synchronous URL fallback used before the manifest has loaded — derives
 * a URL from the registry filename so the layer services never block on
 * the manifest fetch. Once the manifest lands, callers should prefer
 * its URLs over this fallback.
 */
export function fallbackUrl(key: StateKey, kind: keyof ManifestStateUrls): string {
  const entry = STATE_REGISTRY[key];
  switch (kind) {
    case 'tracts':
      return `${FALLBACK_BASE}/${entry.tractFile}`;
    case 'facilities':
      return `${FALLBACK_BASE}/${entry.facilityFile}`;
    case 'physicians':
      return `${FALLBACK_BASE}/${entry.physicianFile}`;
    case 'dataQuality':
      return `${FALLBACK_BASE}/${entry.dataQualityFile}`;
  }
}

@Injectable({ providedIn: 'root' })
export class ManifestService {
  private readonly _manifest = signal<Manifest | null>(null);
  private loadPromise: Promise<Manifest> | null = null;

  /** Read-only signal of the cached manifest; null until first load completes. */
  readonly manifest = this._manifest.asReadonly();

  constructor(private http: HttpClient) {}

  /**
   * Fetch the manifest if not already cached. Idempotent — concurrent
   * callers share the same promise. Failures resolve to null so callers
   * fall back to registry-derived URLs without blocking the UI.
   */
  load(): Promise<Manifest | null> {
    const cached = this._manifest();
    if (cached) return Promise.resolve(cached);
    if (this.loadPromise) return this.loadPromise.catch(() => null);

    this.loadPromise = firstValueFrom(this.http.get<Manifest>(MANIFEST_URL)).then((m) => {
      this._manifest.set(m);
      return m;
    });
    return this.loadPromise.catch((err) => {
      console.warn(`ManifestService: failed to load ${MANIFEST_URL} — falling back to registry URLs`, err);
      return null;
    });
  }

  /**
   * Return the URL for a given state + artifact kind. Prefers the
   * manifest when loaded; falls back to a registry-derived path so
   * callers never block on the manifest fetch.
   */
  urlFor(key: StateKey, kind: keyof ManifestStateUrls): string {
    const m = this._manifest();
    return m?.states?.[key]?.urls?.[kind] ?? fallbackUrl(key, kind);
  }
}
