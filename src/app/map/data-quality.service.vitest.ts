/**
 * Coverage for the per-state data-quality manifest fetcher. Direct service
 * instantiation with a mock HttpClient — runs in vitest without TestBed.
 * Mirrors the contract enforced for the other layer services in
 * `load-state.vitest.ts`.
 */
import { Subject, of } from 'rxjs';
import { DataQualityService } from './data-quality.service';
import type { DataQuality } from './data-quality.helpers';
import { STATE_REGISTRY } from '../state-registry';
import { BEACON_CONFIG } from '../beacon.config';

const NON_LOADED_KEY = 'fl' as const;

function makeManifest(state: 'ma' | 'oh'): DataQuality {
  if (state === 'ma') {
    return {
      state: 'ma',
      adapter: 'download',
      tier: 'full',
      sources: [
        { kind: 'dph', ok: true, count: 142 },
        { kind: 'npi', ok: true, count: 88 },
      ],
      lastRefresh: '2026-05-07T12:00:00.000Z',
      warnings: [],
    };
  }
  return {
    state: 'oh',
    adapter: 'npiOnly',
    tier: 'npi-only',
    sources: [{ kind: 'npi', ok: true, count: 56 }],
    lastRefresh: '2026-05-07T12:00:00.000Z',
    warnings: [],
  };
}

function makeHttpStub(responseFor: (url: string) => DataQuality) {
  const get = vi.fn((url: string) => of(responseFor(url)));
  return { get } as unknown as { get: ReturnType<typeof vi.fn> };
}

describe('DataQualityService.loadState', () => {
  beforeAll(() => {
    expect(STATE_REGISTRY[NON_LOADED_KEY].hasArtifacts).toBe(false);
  });

  it('is a no-op when the state has no published artifacts', async () => {
    const http = makeHttpStub(() => makeManifest('ma'));
    const service = new DataQualityService(http as never);

    await service.loadState(NON_LOADED_KEY);

    expect(http.get).not.toHaveBeenCalled();
    expect(service.get(NON_LOADED_KEY)).toBeNull();
  });

  it('is a no-op for a state disabled in BEACON_CONFIG (TN)', async () => {
    expect(BEACON_CONFIG.states.disabled).toContain('tn');
    const http = makeHttpStub(() => makeManifest('oh'));
    const service = new DataQualityService(http as never);

    await service.loadState('tn');

    expect(http.get).not.toHaveBeenCalled();
    expect(service.get('tn')).toBeNull();
  });

  it('is idempotent: repeat calls do not re-fetch', async () => {
    const http = makeHttpStub(() => makeManifest('ma'));
    const service = new DataQualityService(http as never);

    await service.loadState('ma');
    await service.loadState('ma');
    await service.loadState('ma');

    const maHits = http.get.mock.calls.filter((c) =>
      String(c[0]).endsWith(STATE_REGISTRY['ma'].dataQualityFile),
    );
    expect(maHits.length).toBe(1);
  });

  it('caches the fetched manifest in the byState signal', async () => {
    const http = makeHttpStub((url: string) =>
      url.endsWith(STATE_REGISTRY['ma'].dataQualityFile)
        ? makeManifest('ma')
        : makeManifest('oh'),
    );
    const service = new DataQualityService(http as never);

    await service.loadState('ma');

    const dq = service.get('ma');
    expect(dq?.state).toBe('ma');
    expect(dq?.tier).toBe('full');
    expect(service.byState().get('ma')?.tier).toBe('full');
  });

  it('serves multiple states from the same cache without crosstalk', async () => {
    const http = makeHttpStub((url: string) =>
      url.endsWith(STATE_REGISTRY['ma'].dataQualityFile)
        ? makeManifest('ma')
        : makeManifest('oh'),
    );
    const service = new DataQualityService(http as never);

    await service.loadState('ma');
    await service.loadState('oh');

    expect(service.get('ma')?.tier).toBe('full');
    expect(service.get('oh')?.tier).toBe('npi-only');
  });

  it('shares an in-flight fetch between concurrent callers', async () => {
    const subject = new Subject<DataQuality>();
    const http = { get: vi.fn(() => subject.asObservable()) };
    const service = new DataQualityService(http as never);

    const a = service.loadState('ma');
    const b = service.loadState('ma');

    expect(http.get).toHaveBeenCalledTimes(1);

    subject.next(makeManifest('ma'));
    subject.complete();

    await Promise.all([a, b]);
    expect(http.get).toHaveBeenCalledTimes(1);
    expect(service.get('ma')?.tier).toBe('full');
  });

  it('get(null) returns null', async () => {
    const http = makeHttpStub(() => makeManifest('ma'));
    const service = new DataQualityService(http as never);
    expect(service.get(null)).toBeNull();
  });

  it('byState signal updates reactively when a manifest lands', async () => {
    const http = makeHttpStub(() => makeManifest('ma'));
    const service = new DataQualityService(http as never);

    expect(service.byState().size).toBe(0);
    await service.loadState('ma');
    expect(service.byState().size).toBe(1);
    expect(service.byState().has('ma')).toBe(true);
  });
});
