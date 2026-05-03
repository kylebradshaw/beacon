import { Injectable } from '@angular/core';
import { MapCoreService } from './map-core.service';
import { STATE_REGISTRY, ALL_STATE_KEYS, ALL_ANCHORS } from '../state-registry';
import { environment } from '../../environments/environment';

export interface JumpTarget {
  center: [number, number]; // [lng, lat]
  zoom: number;
}

const LATLONG_RE = /^\s*(-?\d+\.?\d*)\s*,\s*(-?\d+\.?\d*)\s*$/;

const STATE_LOOKUP: Map<string, JumpTarget> = new Map();
for (const key of ALL_STATE_KEYS) {
  const entry = STATE_REGISTRY[key];
  const { north, south, east, west } = entry.bounds;
  const target: JumpTarget = {
    center: [(east + west) / 2, (north + south) / 2],
    zoom: 7,
  };
  STATE_LOOKUP.set(entry.name.toLowerCase(), target);
  STATE_LOOKUP.set(key, target);
}

function matchLatLong(query: string): JumpTarget | null {
  const m = query.match(LATLONG_RE);
  if (!m) return null;
  const a = parseFloat(m[1]);
  const b = parseFloat(m[2]);
  if (isNaN(a) || isNaN(b)) return null;
  // Accept both "lat, lng" and detect from ranges
  const [lat, lng] = Math.abs(a) <= 90 && Math.abs(b) <= 180 ? [a, b] : [b, a];
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { center: [lng, lat], zoom: 12 };
}

function matchState(query: string): JumpTarget | null {
  return STATE_LOOKUP.get(query.toLowerCase().trim()) ?? null;
}

function matchAnchor(query: string): JumpTarget | null {
  const q = query.toLowerCase().trim();
  const anchor = ALL_ANCHORS.find((a) => a.label.toLowerCase().includes(q));
  if (!anchor) return null;
  return { center: [anchor.lng, anchor.lat], zoom: anchor.zoom };
}

const GEOCODE_BASE = 'https://api.mapbox.com/search/geocode/v6/forward';

async function geocode(query: string): Promise<JumpTarget | null> {
  const params = new URLSearchParams({
    q: query,
    access_token: environment.mapboxToken,
    country: 'us',
    limit: '1',
  });
  const response = await fetch(`${GEOCODE_BASE}?${params}`);
  if (!response.ok) return null;
  const data = await response.json();
  const feature = data.features?.[0];
  if (!feature) return null;
  const [lng, lat] = feature.geometry.coordinates;
  const type: string = feature.properties?.feature_type ?? '';
  const zoom = type === 'address' ? 16 : type === 'street' ? 15 : 12;
  return { center: [lng, lat], zoom };
}

@Injectable({ providedIn: 'root' })
export class SearchJumpService {
  constructor(private mapCore: MapCoreService) {}

  async resolve(query: string): Promise<JumpTarget | null> {
    const trimmed = query.trim();
    if (!trimmed) return null;

    // Local matchers (instant, no network)
    const local =
      matchLatLong(trimmed) ?? matchState(trimmed) ?? matchAnchor(trimmed);
    if (local) {
      this.flyTo(local);
      return local;
    }

    // Mapbox Geocoding API fallback
    const remote = await geocode(trimmed);
    if (remote) {
      this.flyTo(remote);
      return remote;
    }

    return null;
  }

  private flyTo(target: JumpTarget): void {
    const map = this.mapCore.getMap();
    if (!map) return;
    map.flyTo({ center: target.center, zoom: target.zoom });
  }
}
