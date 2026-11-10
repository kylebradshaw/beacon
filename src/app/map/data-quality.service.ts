import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { STATE_REGISTRY, isStateLoaded, type StateKey } from '../state-registry';
import type { DataQuality } from './data-quality.helpers';

/**
 * Per-state data-quality manifest fetcher. Mirrors the lazy-load pattern
 * used by the population/facility/physician layer services so the active-
 * state effect in MapComponent can drive all four uniformly.
 *
 * Idempotent: repeat calls for the same key return the same promise. States
 * outside `LOADED_STATE_KEYS` (no published artifacts, or disabled in
 * `BEACON_CONFIG`) are a no-op so the picker/detector wiring can fire freely
 * without 404ing.
 *
 * The `byState` signal updates whenever a new state's manifest lands in the
 * cache, so any consumer (legend, facility detail) can compute its own
 * selector via the active-state-detector signal.
 */
@Injectable({ providedIn: 'root' })
export class DataQualityService {
  private readonly _byState = signal<ReadonlyMap<StateKey, DataQuality>>(new Map());
  private readonly loadStatePromises = new Map<StateKey, Promise<void>>();

  /** Read-only signal of the cached per-state manifests. */
  readonly byState = this._byState.asReadonly();

  constructor(private http: HttpClient) {}

  /** Synchronous lookup of the cache; null when not loaded or not applicable. */
  get(key: StateKey | null): DataQuality | null {
    if (!key) return null;
    return this._byState().get(key) ?? null;
  }

  loadState(key: StateKey): Promise<void> {
    const existing = this.loadStatePromises.get(key);
    if (existing) return existing;

    const entry = STATE_REGISTRY[key];
    if (!isStateLoaded(key)) {
      const noop = Promise.resolve();
      this.loadStatePromises.set(key, noop);
      return noop;
    }

    const promise = firstValueFrom(
      this.http.get<DataQuality>(`/assets/data/${entry.dataQualityFile}`),
    ).then((dq) => {
      this._byState.update((m) => {
        const next = new Map(m);
        next.set(key, dq);
        return next;
      });
    });
    this.loadStatePromises.set(key, promise);
    return promise;
  }
}
