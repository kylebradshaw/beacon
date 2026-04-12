import { Injectable, signal } from '@angular/core';
import mapboxgl from 'mapbox-gl';
import { environment } from '../../environments/environment';

const MA_CENTER: [number, number] = [-71.8, 42.1];
const MA_ZOOM = 7.5;
const OCEAN_NAVY = '#0a1628';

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
    this.map.on('style.load', () => this.tintOcean());

    return this.map;
  }

  getMap(): mapboxgl.Map | null {
    return this.map;
  }

  private tintOcean(): void {
    if (!this.map) return;
    for (const layer of this.map.getStyle().layers ?? []) {
      if (layer.type === 'background') {
        this.map.setPaintProperty(layer.id, 'background-color', OCEAN_NAVY);
      } else if (layer.id.startsWith('water') && layer.type === 'fill') {
        this.map.setPaintProperty(layer.id, 'fill-color', OCEAN_NAVY);
      }
    }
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
