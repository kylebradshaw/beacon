import { Injectable, signal } from '@angular/core';
import mapboxgl from 'mapbox-gl';
import { environment } from '../../environments/environment';

const MA_CENTER: [number, number] = [-71.8, 42.1];
const MA_ZOOM = 7.5;

@Injectable({ providedIn: 'root' })
export class MapCoreService {
  private map: mapboxgl.Map | null = null;
  readonly mapStyle = signal<'dark' | 'light'>('dark');

  private get styleUrl(): string {
    return this.mapStyle() === 'dark'
      ? 'mapbox://styles/mapbox/dark-v11'
      : 'mapbox://styles/mapbox/light-v11';
  }

  initialize(container: HTMLElement): mapboxgl.Map {
    mapboxgl.accessToken = environment.mapboxToken;

    this.map = new mapboxgl.Map({
      container,
      style: this.styleUrl,
      center: MA_CENTER,
      zoom: MA_ZOOM,
    });

    this.map.addControl(new mapboxgl.NavigationControl(), 'bottom-right');

    return this.map;
  }

  getMap(): mapboxgl.Map | null {
    return this.map;
  }

  toggleStyle(): void {
    if (!this.map) return;
    this.mapStyle.set(this.mapStyle() === 'dark' ? 'light' : 'dark');
    this.map.setStyle(this.styleUrl);
  }

  destroy(): void {
    this.map?.remove();
    this.map = null;
  }
}
