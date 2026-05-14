import { TestBed } from '@angular/core/testing';
import mapboxgl from 'mapbox-gl';
import { MapCoreService } from './map-core.service';

// JSDOM has no WebGL; replace the Map and NavigationControl constructors
// on the imported namespace before each test so MapCoreService's
// `new mapboxgl.Map(...)` returns our fake. Done at test-time (not via
// vi.mock) to avoid module-hoisting races with other spec files that
// import services transitively touching mapbox-gl.
class FakeMap {
  handlers: Record<string, Function[]> = {};
  constructor(public opts: unknown) {}
  addControl = vi.fn();
  on = vi.fn((event: string, fn: Function) => {
    (this.handlers[event] ??= []).push(fn);
  });
  setPaintProperty = vi.fn();
  setStyle = vi.fn();
  remove = vi.fn();
  getStyle = vi.fn().mockReturnValue({
    layers: [
      { id: 'background', type: 'background' },
      { id: 'water', type: 'fill' },
      { id: 'water-shadow', type: 'fill' },
      { id: 'place-label', type: 'symbol' },
      { id: 'unrelated', type: 'fill' },
    ],
  });
}

let originalMap: typeof mapboxgl.Map;
let originalNav: typeof mapboxgl.NavigationControl;

describe('MapCoreService', () => {
  let service: MapCoreService;

  beforeEach(() => {
    originalMap = mapboxgl.Map;
    originalNav = mapboxgl.NavigationControl;
    (mapboxgl as unknown as { Map: unknown }).Map = FakeMap;
    (mapboxgl as unknown as { NavigationControl: unknown }).NavigationControl = class {};
    TestBed.configureTestingModule({});
    service = TestBed.inject(MapCoreService);
  });

  afterEach(() => {
    (mapboxgl as unknown as { Map: unknown }).Map = originalMap;
    (mapboxgl as unknown as { NavigationControl: unknown }).NavigationControl = originalNav;
  });

  it('initialize returns a map and stores it', () => {
    const container = document.createElement('div');
    const map = service.initialize(container);
    expect(map).toBeTruthy();
    expect(service.getMap()).toBe(map);
  });

  it('tintOcean repaints background, water, and symbol layers on style.load', () => {
    const container = document.createElement('div');
    const map = service.initialize(container) as unknown as {
      handlers: Record<string, Function[]>;
      setPaintProperty: ReturnType<typeof vi.fn>;
    };
    // Trigger style.load handler
    map.handlers['style.load'][0]();
    const calls = map.setPaintProperty.mock.calls;
    const props = calls.map((c) => `${c[0]}:${c[1]}`);
    expect(props).toContain('background:background-color');
    expect(props).toContain('water:fill-color');
    expect(props).toContain('water-shadow:fill-color');
    expect(props).toContain('place-label:text-color');
  });

  it('toggleStyle is a no-op before initialize', () => {
    service.toggleStyle();
    expect(service.mapStyle()).toBe('dark');
  });

  it('toggleStyle flips the style signal and calls setStyle', () => {
    const container = document.createElement('div');
    const map = service.initialize(container) as unknown as { setStyle: ReturnType<typeof vi.fn> };
    service.toggleStyle();
    expect(service.mapStyle()).toBe('light');
    expect(map.setStyle).toHaveBeenCalled();
    service.toggleStyle();
    expect(service.mapStyle()).toBe('dark');
  });

  it('destroy removes the map and clears state', () => {
    const container = document.createElement('div');
    const map = service.initialize(container) as unknown as { remove: ReturnType<typeof vi.fn> };
    service.destroy();
    expect(map.remove).toHaveBeenCalled();
    expect(service.getMap()).toBeNull();
  });

  it('destroy without prior initialize is a no-op', () => {
    expect(() => service.destroy()).not.toThrow();
  });
});
