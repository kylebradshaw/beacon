import { TestBed } from '@angular/core/testing';
import { ActiveStateDetectorService, detectState } from './active-state-detector.service';
import { MapCoreService } from './map-core.service';

describe('ActiveStateDetectorService', () => {
  describe('class wiring', () => {
    let mapMock: {
      on: ReturnType<typeof vi.fn>;
      off: ReturnType<typeof vi.fn>;
      getCenter: ReturnType<typeof vi.fn>;
    };
    let mapCore: { getMap: ReturnType<typeof vi.fn> };

    beforeEach(() => {
      mapMock = {
        on: vi.fn(),
        off: vi.fn(),
        getCenter: vi.fn().mockReturnValue({ lat: 42.36, lng: -71.06 }),
      };
      mapCore = { getMap: vi.fn().mockReturnValue(mapMock) };
      TestBed.configureTestingModule({
        providers: [{ provide: MapCoreService, useValue: mapCore }],
      });
    });

    it('attach reads center and registers a moveend listener', () => {
      const service = TestBed.inject(ActiveStateDetectorService);
      service.attach();
      expect(mapMock.on).toHaveBeenCalledWith('moveend', expect.any(Function));
      expect(service.activeState()).toBe('ma');
    });

    it('attach is a no-op when map is unavailable', () => {
      mapCore.getMap.mockReturnValue(null);
      const service = TestBed.inject(ActiveStateDetectorService);
      service.attach();
      expect(service.activeState()).toBeNull();
    });

    it('moveend handler updates active state', () => {
      const service = TestBed.inject(ActiveStateDetectorService);
      service.attach();
      const handler = mapMock.on.mock.calls[0][1];
      mapMock.getCenter.mockReturnValue({ lat: 36.16, lng: -86.78 });
      handler();
      expect(service.activeState()).toBe('tn');
    });

    it('ngOnDestroy removes the handler when attached', () => {
      const service = TestBed.inject(ActiveStateDetectorService);
      service.attach();
      service.ngOnDestroy();
      expect(mapMock.off).toHaveBeenCalledWith('moveend', expect.any(Function));
    });

    it('ngOnDestroy is safe when never attached', () => {
      const service = TestBed.inject(ActiveStateDetectorService);
      expect(() => service.ngOnDestroy()).not.toThrow();
    });
  });

  describe('detectState (pure function)', () => {
    it('should return "ma" for coordinates inside Massachusetts bounds', () => {
      // Boston area
      expect(detectState(42.36, -71.06)).toBe('ma');
      // Springfield, western MA
      expect(detectState(42.1, -72.59)).toBe('ma');
    });

    it('should return "tn" for coordinates inside Tennessee bounds', () => {
      // Monteagle
      expect(detectState(35.24, -85.84)).toBe('tn');
      // Nashville
      expect(detectState(36.16, -86.78)).toBe('tn');
      // Memphis area
      expect(detectState(35.15, -90.05)).toBe('tn');
    });

    it('should return null for coordinates outside every registered state', () => {
      // Middle of the Atlantic
      expect(detectState(40.0, -60.0)).toBeNull();
      // Mexico (south of TX)
      expect(detectState(25.0, -100.0)).toBeNull();
      // Open Pacific (well outside HI bounds)
      expect(detectState(35.0, -150.0)).toBeNull();
    });

    it('should return the correct state for edge coordinates on bounds', () => {
      // TN south bound — overlaps AL bbox; smallest-area tiebreak picks TN.
      expect(detectState(34.98, -86.0)).toBe('tn');
      // Memphis sits inside both TN and AR bbox; smallest-area picks TN.
      expect(detectState(35.15, -90.05)).toBe('tn');
    });

    it('prefers smaller-bbox states over their larger neighbors', () => {
      // DC sits inside MD and VA bbox; the smallest-area tiebreak resolves it.
      expect(detectState(38.9072, -77.0369)).toBe('dc');
      // RI overlaps MA bbox; smallest-area picks RI.
      expect(detectState(41.82, -71.41)).toBe('ri');
    });
  });
});
