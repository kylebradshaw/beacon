import { Subject, of, throwError } from 'rxjs';
import { ManifestService, fallbackUrl, type Manifest } from './manifest.service';
import { STATE_REGISTRY } from '../state-registry';

function makeManifest(overrides: Partial<Manifest> = {}): Manifest {
  return {
    version: 1,
    generatedAt: '2026-05-07T12:00:00.000Z',
    baseUrl: 'https://example.blob/v/123',
    tiles: { tracts: 'https://example.blob/tiles/tracts.pmtiles' },
    states: {
      ma: {
        state: 'ma',
        hasArtifacts: true,
        tier: 'full',
        lastRefresh: '2026-05-07T12:00:00.000Z',
        warnings: [],
        urls: {
          tracts: 'https://example.blob/v/123/ma-tracts.geojson',
          facilities: 'https://example.blob/v/123/ma-facilities.geojson',
          physicians: 'https://example.blob/v/123/ma-physicians.geojson',
          dataQuality: 'https://example.blob/v/123/ma-data-quality.json',
        },
      },
    } as unknown as Manifest['states'],
    ...overrides,
  };
}

function httpStub(get: ReturnType<typeof vi.fn>) {
  return { get } as unknown as { get: ReturnType<typeof vi.fn> };
}

describe('fallbackUrl', () => {
  it('derives the tract URL from the registry filename', () => {
    expect(fallbackUrl('ma', 'tracts')).toBe(`/assets/data/${STATE_REGISTRY.ma.tractFile}`);
  });

  it('derives all four artifact kinds', () => {
    expect(fallbackUrl('tn', 'facilities')).toContain('tn-facilities');
    expect(fallbackUrl('tn', 'physicians')).toContain('tn-physicians');
    expect(fallbackUrl('tn', 'dataQuality')).toContain('tn-data-quality');
  });
});

describe('ManifestService.load', () => {
  it('caches the fetched manifest in the signal', async () => {
    const m = makeManifest();
    const service = new ManifestService(httpStub(vi.fn(() => of(m))) as never);

    expect(service.manifest()).toBeNull();
    const result = await service.load();
    expect(result).toBe(m);
    expect(service.manifest()).toBe(m);
  });

  it('is idempotent — repeat calls do not re-fetch', async () => {
    const get = vi.fn(() => of(makeManifest()));
    const service = new ManifestService(httpStub(get) as never);

    await service.load();
    await service.load();
    await service.load();

    expect(get).toHaveBeenCalledTimes(1);
  });

  it('shares an in-flight fetch between concurrent callers', async () => {
    const subject = new Subject<Manifest>();
    const get = vi.fn(() => subject.asObservable());
    const service = new ManifestService(httpStub(get) as never);

    const a = service.load();
    const b = service.load();
    expect(get).toHaveBeenCalledTimes(1);

    subject.next(makeManifest());
    subject.complete();

    await Promise.all([a, b]);
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('resolves to null on fetch failure (callers fall back to registry URLs)', async () => {
    // The service logs a console.warn on fetch failure — that's the
    // contract we're asserting. Stub it here so the expected warning
    // doesn't leak into test output.
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const get = vi.fn(() => throwError(() => new Error('boom')));
    const service = new ManifestService(httpStub(get) as never);

    const result = await service.load();
    expect(result).toBeNull();
    expect(service.manifest()).toBeNull();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe('ManifestService.urlFor', () => {
  it('returns the registry-derived fallback before the manifest loads', () => {
    const service = new ManifestService(httpStub(vi.fn(() => of(makeManifest()))) as never);
    expect(service.urlFor('ma', 'tracts')).toBe(`/assets/data/${STATE_REGISTRY.ma.tractFile}`);
  });

  it('returns the manifest URL once loaded', async () => {
    const m = makeManifest();
    const service = new ManifestService(httpStub(vi.fn(() => of(m))) as never);
    await service.load();
    expect(service.urlFor('ma', 'tracts')).toBe(m.states.ma.urls.tracts);
  });

  it('falls back to registry URL for states not in the manifest', async () => {
    const m = makeManifest(); // ma only
    const service = new ManifestService(httpStub(vi.fn(() => of(m))) as never);
    await service.load();
    expect(service.urlFor('tn', 'tracts')).toBe(`/assets/data/${STATE_REGISTRY.tn.tractFile}`);
  });
});
