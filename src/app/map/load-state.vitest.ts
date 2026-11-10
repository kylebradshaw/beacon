/**
 * Coverage for the per-state lazy-load primitive on the three layer services.
 * Direct service instantiation with a mock HttpClient — runs in vitest
 * without TestBed / @angular/platform-browser. The contract being asserted
 * is the one the picker + active-state-detector wiring depends on:
 *   - loadState(key) is idempotent across repeat calls
 *   - loadState(key) is a no-op for states with hasArtifacts: false
 *   - loadState(key) is a no-op for states in BEACON_CONFIG.states.disabled
 *   - loadState(key) for an already-bootstrapped state does not re-fetch
 *   - the fetched data lands in the per-state cache
 */
import { Subject, of } from 'rxjs';
import type { FeatureCollection, Point } from 'geojson';
import { PopulationLayerService } from './population-layer.service';
import {
  FacilityLayerService,
  type FacilityProperties,
} from './facility-layer.service';
import {
  PhysicianLayerService,
  type PhysicianFeatureProperties,
} from './physician-layer.service';
import { LOADED_STATE_KEYS, STATE_REGISTRY } from '../state-registry';
import { BEACON_CONFIG } from '../beacon.config';

function emptyTracts(): FeatureCollection {
  return { type: 'FeatureCollection', features: [] };
}

function emptyFacilities(): FeatureCollection<Point, FacilityProperties> {
  return { type: 'FeatureCollection', features: [] };
}

function emptyPhysicians(): FeatureCollection<Point, PhysicianFeatureProperties> {
  return { type: 'FeatureCollection', features: [] };
}

function makeHttpStub<T>(responseFor: (url: string) => T) {
  const get = vi.fn((url: string) => of(responseFor(url)));
  return { get } as unknown as { get: ReturnType<typeof vi.fn> };
}

// Pick a non-LOADED state from the registry — its hasArtifacts is false so
// loadState should no-op without firing http. ('fl' is a safe choice today;
// the assertion below verifies this assumption against the registry.)
const NON_LOADED_KEY = 'fl' as const;

describe('PopulationLayerService.loadState', () => {
  beforeAll(() => {
    expect(STATE_REGISTRY[NON_LOADED_KEY].hasArtifacts).toBe(false);
  });

  it('is a no-op when the state has no published artifacts', async () => {
    const http = makeHttpStub(() => emptyTracts());
    const service = new PopulationLayerService(http as never);

    await service.loadState(NON_LOADED_KEY);

    expect(http.get).not.toHaveBeenCalled();
  });

  it('is idempotent: repeat calls do not re-fetch', async () => {
    const http = makeHttpStub(() => emptyTracts());
    const service = new PopulationLayerService(http as never);

    await service.loadState('ma');
    await service.loadState('ma');
    await service.loadState('ma');

    const maHits = http.get.mock.calls.filter((c) =>
      String(c[0]).endsWith(STATE_REGISTRY['ma'].tractFile),
    );
    expect(maHits.length).toBe(1);
  });

  it('does not re-fetch a state that addToMap already bootstrapped', async () => {
    const http = makeHttpStub(() => emptyTracts());
    const service = new PopulationLayerService(http as never);
    const fakeMap = {
      addSource: vi.fn(),
      addLayer: vi.fn(),
      getStyle: vi.fn().mockReturnValue({ layers: [] }),
      on: vi.fn(),
      getCanvas: vi.fn().mockReturnValue({ style: {} }),
      getSource: vi.fn().mockReturnValue({ setData: vi.fn() }),
    };

    await service.addToMap(fakeMap as never);
    const callsAfterBoot = http.get.mock.calls.length;
    expect(callsAfterBoot).toBe(LOADED_STATE_KEYS.length);

    for (const key of LOADED_STATE_KEYS) {
      await service.loadState(key);
    }

    expect(http.get.mock.calls.length).toBe(callsAfterBoot);
  });

  it('caches the fetched collection so a post-bootstrap loadState refreshes the source from cache', async () => {
    const http = makeHttpStub((url: string) => {
      if (url.endsWith(STATE_REGISTRY['ma'].tractFile)) {
        return {
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: { geoid: '25-test' },
              geometry: { type: 'Point', coordinates: [-71, 42] },
            },
          ],
        } as FeatureCollection;
      }
      return emptyTracts();
    });
    const service = new PopulationLayerService(http as never);
    const setData = vi.fn();
    const fakeMap = {
      addSource: vi.fn(),
      addLayer: vi.fn(),
      getStyle: vi.fn().mockReturnValue({ layers: [] }),
      on: vi.fn(),
      getCanvas: vi.fn().mockReturnValue({ style: {} }),
      getSource: vi.fn().mockReturnValue({ setData }),
    };

    await service.addToMap(fakeMap as never);
    await service.loadState('ma');

    // setData was triggered by the post-bootstrap loadState, with the cached
    // ma collection (single test feature) — no extra http fired.
    expect(setData).toHaveBeenCalled();
    const lastCall = setData.mock.calls.at(-1)![0] as FeatureCollection;
    expect(lastCall.features.some((f) => (f.properties as { geoid?: string })?.geoid === '25-test')).toBe(true);
  });
});

describe('FacilityLayerService.loadState', () => {
  it('is a no-op when the state has no published artifacts', async () => {
    const http = makeHttpStub(() => emptyFacilities());
    const service = new FacilityLayerService(http as never);

    await service.loadState(NON_LOADED_KEY);

    expect(http.get).not.toHaveBeenCalled();
  });

  it('is idempotent: repeat calls do not re-fetch', async () => {
    const http = makeHttpStub(() => emptyFacilities());
    const service = new FacilityLayerService(http as never);

    await service.loadState('oh');
    await service.loadState('oh');

    const ohHits = http.get.mock.calls.filter((c) =>
      String(c[0]).endsWith(STATE_REGISTRY['oh'].facilityFile),
    );
    expect(ohHits.length).toBe(1);
  });

  it('does not re-fetch a state that addToMap already bootstrapped', async () => {
    const http = makeHttpStub(() => emptyFacilities());
    const service = new FacilityLayerService(http as never);
    const fakeMap = {
      addSource: vi.fn(),
      addLayer: vi.fn(),
      on: vi.fn(),
      getCanvas: vi.fn().mockReturnValue({ style: {} }),
      getSource: vi.fn().mockReturnValue({ setData: vi.fn() }),
    };

    await service.addToMap(fakeMap as never);
    const callsAfterBoot = http.get.mock.calls.length;
    expect(callsAfterBoot).toBe(LOADED_STATE_KEYS.length);

    for (const key of LOADED_STATE_KEYS) {
      await service.loadState(key);
    }

    expect(http.get.mock.calls.length).toBe(callsAfterBoot);
  });
});

describe('PopulationLayerService.addToMap seedKeys', () => {
  function fakeMap() {
    return {
      addSource: vi.fn(),
      addLayer: vi.fn(),
      getStyle: vi.fn().mockReturnValue({ layers: [] }),
      on: vi.fn(),
      getCanvas: vi.fn().mockReturnValue({ style: {} }),
      getSource: vi.fn().mockReturnValue({ setData: vi.fn() }),
    };
  }

  it('with explicit seed=[] does not fetch any state on bootstrap', async () => {
    const http = makeHttpStub(() => emptyTracts());
    const service = new PopulationLayerService(http as never);

    await service.addToMap(fakeMap() as never, []);

    expect(http.get).not.toHaveBeenCalled();
  });

  it('with seed=["ma"] fetches only ma, not oh', async () => {
    const http = makeHttpStub(() => emptyTracts());
    const service = new PopulationLayerService(http as never);

    await service.addToMap(fakeMap() as never, ['ma']);

    const urls = http.get.mock.calls.map((c) => String(c[0]));
    expect(urls.some((u) => u.endsWith(STATE_REGISTRY['ma'].tractFile))).toBe(true);
    expect(urls.some((u) => u.endsWith(STATE_REGISTRY['oh'].tractFile))).toBe(false);
  });

  it('post-bootstrap loadState for an unseeded LOADED state fires exactly one fetch', async () => {
    const http = makeHttpStub(() => emptyTracts());
    const service = new PopulationLayerService(http as never);

    await service.addToMap(fakeMap() as never, ['ma']);
    expect(http.get.mock.calls.length).toBe(1);

    // oh was NOT in the seed; lazy-loading it via loadState should fetch once.
    await service.loadState('oh');
    const ohHits = http.get.mock.calls.filter((c) =>
      String(c[0]).endsWith(STATE_REGISTRY['oh'].tractFile),
    );
    expect(ohHits.length).toBe(1);

    // And re-calling loadState('oh') is still idempotent.
    await service.loadState('oh');
    const ohHitsAfter = http.get.mock.calls.filter((c) =>
      String(c[0]).endsWith(STATE_REGISTRY['oh'].tractFile),
    );
    expect(ohHitsAfter.length).toBe(1);
  });
});

describe('FacilityLayerService.addToMap seedKeys', () => {
  function fakeMap() {
    return {
      addSource: vi.fn(),
      addLayer: vi.fn(),
      on: vi.fn(),
      getCanvas: vi.fn().mockReturnValue({ style: {} }),
      getSource: vi.fn().mockReturnValue({ setData: vi.fn() }),
    };
  }

  it('with explicit seed=[] does not fetch any state on bootstrap', async () => {
    const http = makeHttpStub(() => emptyFacilities());
    const service = new FacilityLayerService(http as never);

    await service.addToMap(fakeMap() as never, []);

    expect(http.get).not.toHaveBeenCalled();
  });

  it('with seed=["oh"] fetches only oh, not ma', async () => {
    const http = makeHttpStub(() => emptyFacilities());
    const service = new FacilityLayerService(http as never);

    await service.addToMap(fakeMap() as never, ['oh']);

    const urls = http.get.mock.calls.map((c) => String(c[0]));
    expect(urls.some((u) => u.endsWith(STATE_REGISTRY['oh'].facilityFile))).toBe(true);
    expect(urls.some((u) => u.endsWith(STATE_REGISTRY['ma'].facilityFile))).toBe(false);
  });

  it('seed containing a non-LOADED state silently no-ops, no http fired', async () => {
    const http = makeHttpStub(() => emptyFacilities());
    const service = new FacilityLayerService(http as never);

    await service.addToMap(fakeMap() as never, [NON_LOADED_KEY]);

    expect(http.get).not.toHaveBeenCalled();
  });
});

describe('PhysicianLayerService.load seedKeys', () => {
  it('with explicit seed=[] does not fetch any state but still flips loaded()', async () => {
    const http = makeHttpStub(() => emptyPhysicians());
    const service = new PhysicianLayerService(http as never);

    await service.load([]);

    expect(http.get).not.toHaveBeenCalled();
    expect(service.loaded()).toBe(true);
  });

  it('with seed=["ma"] fetches only ma; subsequent load() calls remain idempotent regardless of arg', async () => {
    const http = makeHttpStub(() => emptyPhysicians());
    const service = new PhysicianLayerService(http as never);

    await service.load(['ma']);
    expect(http.get.mock.calls.length).toBe(1);

    // A second load() with a different seed must NOT re-bootstrap; the
    // load promise is one-shot. Lazy-loading 'oh' is the post-bootstrap path.
    await service.load(['oh']);
    expect(http.get.mock.calls.length).toBe(1);

    await service.loadState('oh');
    const ohHits = http.get.mock.calls.filter((c) =>
      String(c[0]).endsWith(STATE_REGISTRY['oh'].physicianFile),
    );
    expect(ohHits.length).toBe(1);
  });
});

describe('PhysicianLayerService.loadState', () => {
  it('is a no-op when the state has no published artifacts', async () => {
    const http = makeHttpStub(() => emptyPhysicians());
    const service = new PhysicianLayerService(http as never);

    await service.loadState(NON_LOADED_KEY);

    expect(http.get).not.toHaveBeenCalled();
  });

  it('is idempotent: repeat calls do not re-fetch', async () => {
    const http = makeHttpStub(() => emptyPhysicians());
    const service = new PhysicianLayerService(http as never);

    await service.loadState('ma');
    await service.loadState('ma');

    const maHits = http.get.mock.calls.filter((c) =>
      String(c[0]).endsWith(STATE_REGISTRY['ma'].physicianFile),
    );
    expect(maHits.length).toBe(1);
  });

  it('bootstrap load() shares the cache with loadState — post-bootstrap loadState does not re-fetch', async () => {
    const http = makeHttpStub(() => emptyPhysicians());
    const service = new PhysicianLayerService(http as never);

    await service.load();
    expect(service.loaded()).toBe(true);
    const callsAfterBoot = http.get.mock.calls.length;
    expect(callsAfterBoot).toBe(LOADED_STATE_KEYS.length);

    for (const key of LOADED_STATE_KEYS) {
      await service.loadState(key);
    }

    expect(http.get.mock.calls.length).toBe(callsAfterBoot);
  });

  it('an in-flight per-state load is shared by concurrent callers', async () => {
    const subject = new Subject<FeatureCollection<Point, PhysicianFeatureProperties>>();
    const http = { get: vi.fn(() => subject.asObservable()) };
    const service = new PhysicianLayerService(http as never);

    const a = service.loadState('ma');
    const b = service.loadState('ma');

    expect(http.get).toHaveBeenCalledTimes(1);

    subject.next(emptyPhysicians());
    subject.complete();

    await Promise.all([a, b]);
    expect(http.get).toHaveBeenCalledTimes(1);
  });
});

describe('states disabled in BEACON_CONFIG', () => {
  const DISABLED_KEY = 'tn' as const;

  beforeAll(() => {
    expect(STATE_REGISTRY[DISABLED_KEY].hasArtifacts).toBe(true);
    expect(BEACON_CONFIG.states.disabled).toContain(DISABLED_KEY);
  });

  it('PopulationLayerService.loadState fires no http for a disabled state', async () => {
    const http = makeHttpStub(() => emptyTracts());
    const service = new PopulationLayerService(http as never);

    await service.loadState(DISABLED_KEY);

    expect(http.get).not.toHaveBeenCalled();
  });

  it('FacilityLayerService.loadState fires no http for a disabled state', async () => {
    const http = makeHttpStub(() => emptyFacilities());
    const service = new FacilityLayerService(http as never);

    await service.loadState(DISABLED_KEY);

    expect(http.get).not.toHaveBeenCalled();
  });

  it('FacilityLayerService.addToMap with a disabled seed fires no http', async () => {
    const http = makeHttpStub(() => emptyFacilities());
    const service = new FacilityLayerService(http as never);
    const fakeMap = {
      addSource: vi.fn(),
      addLayer: vi.fn(),
      on: vi.fn(),
      getCanvas: vi.fn().mockReturnValue({ style: {} }),
      getSource: vi.fn().mockReturnValue({ setData: vi.fn() }),
    };

    await service.addToMap(fakeMap as never, [DISABLED_KEY]);

    expect(http.get).not.toHaveBeenCalled();
  });

  it('PhysicianLayerService.loadState fires no http for a disabled state', async () => {
    const http = makeHttpStub(() => emptyPhysicians());
    const service = new PhysicianLayerService(http as never);

    await service.loadState(DISABLED_KEY);

    expect(http.get).not.toHaveBeenCalled();
  });
});
