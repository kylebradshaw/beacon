import { Injectable, signal, OnDestroy } from '@angular/core';
import {
  STATE_REGISTRY,
  ALL_STATE_KEYS,
  type StateKey,
} from '../state-registry';
import { MapCoreService } from './map-core.service';
import type mapboxgl from 'mapbox-gl';

@Injectable({ providedIn: 'root' })
export class ActiveStateDetectorService implements OnDestroy {
  readonly activeState = signal<StateKey | null>(null);
  private moveHandler: (() => void) | null = null;
  private map: mapboxgl.Map | null = null;

  constructor(private mapCore: MapCoreService) {}

  /** Call once after the map is loaded to start watching viewport center. */
  attach(): void {
    this.map = this.mapCore.getMap();
    if (!this.map) return;

    this.moveHandler = () => this.update();
    this.map.on('moveend', this.moveHandler);
    this.update();
  }

  private update(): void {
    if (!this.map) return;
    const center = this.map.getCenter();
    this.activeState.set(detectState(center.lat, center.lng));
  }

  ngOnDestroy(): void {
    if (this.map && this.moveHandler) {
      this.map.off('moveend', this.moveHandler);
    }
  }
}

/**
 * Pure helper — exported for unit testing without a real map.
 *
 * Bounding boxes overlap (NH/MA, AR/TN, MD/VA/DC, …). When several states
 * contain the point, prefer the one with the smallest bbox area — DC wins
 * over MD/VA, RI over MA/CT — which approximates point-in-polygon for the
 * common case without carrying real geometry. Border-straddling points
 * remain best-effort.
 */
export function detectState(lat: number, lng: number): StateKey | null {
  let best: StateKey | null = null;
  let bestArea = Number.POSITIVE_INFINITY;
  for (const key of ALL_STATE_KEYS) {
    const { bounds } = STATE_REGISTRY[key];
    if (
      lat >= bounds.south &&
      lat <= bounds.north &&
      lng >= bounds.west &&
      lng <= bounds.east
    ) {
      const area = (bounds.north - bounds.south) * (bounds.east - bounds.west);
      if (area < bestArea) {
        bestArea = area;
        best = key;
      }
    }
  }
  return best;
}
