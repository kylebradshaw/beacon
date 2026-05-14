import { TestBed } from '@angular/core/testing';
import { SearchJumpService } from './search-jump.service';
import { MapCoreService } from './map-core.service';
import { STATE_REGISTRY, ALL_ANCHORS } from '../state-registry';

describe('SearchJumpService', () => {
  let service: SearchJumpService;
  let mapCore: { getMap: ReturnType<typeof vi.fn>; flyToCalls: { center: [number, number]; zoom: number }[] };
  let originalFetch: typeof fetch;

  beforeEach(() => {
    mapCore = {
      getMap: vi.fn(),
      flyToCalls: [],
    };
    const map = { flyTo: (opts: { center: [number, number]; zoom: number }) => mapCore.flyToCalls.push(opts) };
    mapCore.getMap.mockReturnValue(map);

    TestBed.configureTestingModule({
      providers: [
        { provide: MapCoreService, useValue: mapCore },
        SearchJumpService,
      ],
    });
    service = TestBed.inject(SearchJumpService);
    originalFetch = globalThis.fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('returns null for empty query', async () => {
    expect(await service.resolve('')).toBeNull();
    expect(await service.resolve('   ')).toBeNull();
  });

  it('resolves "lat, lng" within range', async () => {
    const r = await service.resolve('42.36, -71.06');
    expect(r).toEqual({ center: [-71.06, 42.36], zoom: 12 });
    expect(mapCore.flyToCalls).toHaveLength(1);
  });

  it('flips order when first value is out of lat range', async () => {
    // |-100| > 90, so the parser swaps to lat=42.36, lng=-100
    const r = await service.resolve('-100, 42.36');
    expect(r?.center).toEqual([-100, 42.36]);
  });

  it('rejects lat/lng outside global bounds', async () => {
    globalThis.fetch = vi.fn(async () =>
      ({ ok: true, json: async () => ({ features: [] }) } as Response),
    );
    const r = await service.resolve('999, 999');
    expect(r).toBeNull();
  });

  it('resolves a state by full name', async () => {
    const r = await service.resolve('Massachusetts');
    expect(r).not.toBeNull();
    const ma = STATE_REGISTRY.ma.bounds;
    expect(r!.center[0]).toBeCloseTo((ma.east + ma.west) / 2, 5);
    expect(r!.zoom).toBe(7);
  });

  it('resolves a state by two-letter key', async () => {
    const r = await service.resolve('ma');
    expect(r).not.toBeNull();
  });

  it('resolves an anchor by label substring', async () => {
    const anchor = ALL_ANCHORS[0];
    const r = await service.resolve(anchor.label);
    expect(r).toEqual({ center: [anchor.lng, anchor.lat], zoom: anchor.zoom });
  });

  it('falls back to mapbox geocoding when no local match', async () => {
    globalThis.fetch = vi.fn(async () =>
      ({
        ok: true,
        json: async () => ({
          features: [
            {
              geometry: { coordinates: [-73.0, 40.0] },
              properties: { feature_type: 'address' },
            },
          ],
        }),
      } as Response),
    );
    const r = await service.resolve('123 Imaginary Way');
    expect(r).toEqual({ center: [-73.0, 40.0], zoom: 16 });
  });

  it('uses zoom 15 for street feature_type', async () => {
    globalThis.fetch = vi.fn(async () =>
      ({
        ok: true,
        json: async () => ({
          features: [
            { geometry: { coordinates: [-73.0, 40.0] }, properties: { feature_type: 'street' } },
          ],
        }),
      } as Response),
    );
    const r = await service.resolve('Imaginary Street');
    expect(r?.zoom).toBe(15);
  });

  it('uses zoom 12 for other feature types', async () => {
    globalThis.fetch = vi.fn(async () =>
      ({
        ok: true,
        json: async () => ({
          features: [
            { geometry: { coordinates: [-73.0, 40.0] }, properties: { feature_type: 'place' } },
          ],
        }),
      } as Response),
    );
    const r = await service.resolve('Some City');
    expect(r?.zoom).toBe(12);
  });

  it('returns null when geocoding response is !ok', async () => {
    globalThis.fetch = vi.fn(async () => ({ ok: false } as Response));
    expect(await service.resolve('unknown-place-xyz')).toBeNull();
  });

  it('returns null when geocoding response has no features', async () => {
    globalThis.fetch = vi.fn(async () =>
      ({ ok: true, json: async () => ({ features: [] }) } as Response),
    );
    expect(await service.resolve('unknown-place-xyz')).toBeNull();
  });

  it('does not throw when map is unavailable', async () => {
    mapCore.getMap.mockReturnValue(null);
    const r = await service.resolve('42.36, -71.06');
    expect(r).not.toBeNull();
  });
});
