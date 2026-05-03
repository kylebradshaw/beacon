import { Injectable, signal } from '@angular/core';
import { ALL_ANCHORS, type AnchorPoint } from '../state-registry';
import { MapCoreService } from './map-core.service';

@Injectable({ providedIn: 'root' })
export class AnchorNavigatorService {
  readonly anchors: readonly AnchorPoint[] = ALL_ANCHORS;
  readonly currentIndex = signal<number>(0);

  constructor(private mapCore: MapCoreService) {}

  flyTo(index: number): void {
    if (index < 0 || index >= this.anchors.length) return;
    this.currentIndex.set(index);
    const anchor = this.anchors[index];
    const map = this.mapCore.getMap();
    if (!map) return;
    map.flyTo({ center: [anchor.lng, anchor.lat], zoom: anchor.zoom });
  }

  next(): void {
    const nextIndex = (this.currentIndex() + 1) % this.anchors.length;
    this.flyTo(nextIndex);
  }

  prev(): void {
    const prevIndex =
      (this.currentIndex() - 1 + this.anchors.length) % this.anchors.length;
    this.flyTo(prevIndex);
  }
}
