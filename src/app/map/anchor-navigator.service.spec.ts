import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { AnchorNavigatorService } from './anchor-navigator.service';
import { MapCoreService } from './map-core.service';

describe('AnchorNavigatorService', () => {
  let service: AnchorNavigatorService;
  let flyToSpy: ReturnType<typeof vi.fn>;
  let mockMap: { flyTo: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    flyToSpy = vi.fn();
    mockMap = { flyTo: flyToSpy };

    const mockMapCore = {
      getMap: vi.fn().mockReturnValue(mockMap),
      mapStyle: signal<'dark' | 'light'>('dark'),
    };

    TestBed.configureTestingModule({
      providers: [
        AnchorNavigatorService,
        { provide: MapCoreService, useValue: mockMapCore },
      ],
    });

    service = TestBed.inject(AnchorNavigatorService);
  });

  it('should have three anchors (Golden Way, Monteagle, Tracy City)', () => {
    expect(service.anchors.length).toBe(3);
    expect(service.anchors[0].label).toBe('Golden Way');
    expect(service.anchors[1].label).toBe('Monteagle');
    expect(service.anchors[2].label).toBe('Tracy City');
  });

  it('should start at index 0', () => {
    expect(service.currentIndex()).toBe(0);
  });

  it('flyTo should update currentIndex and call map.flyTo', () => {
    service.flyTo(1);
    expect(service.currentIndex()).toBe(1);
    expect(flyToSpy).toHaveBeenCalledWith({
      center: [service.anchors[1].lng, service.anchors[1].lat],
      zoom: service.anchors[1].zoom,
    });
  });

  it('flyTo should ignore out-of-range indices', () => {
    service.flyTo(-1);
    expect(service.currentIndex()).toBe(0);
    expect(flyToSpy).not.toHaveBeenCalled();

    service.flyTo(99);
    expect(service.currentIndex()).toBe(0);
    expect(flyToSpy).not.toHaveBeenCalled();
  });

  it('next() should cycle 0 → 1 → 2 → 0', () => {
    expect(service.currentIndex()).toBe(0);
    service.next();
    expect(service.currentIndex()).toBe(1);
    service.next();
    expect(service.currentIndex()).toBe(2);
    service.next();
    expect(service.currentIndex()).toBe(0); // wrap
  });

  it('prev() should cycle 0 → 2 → 1 → 0', () => {
    expect(service.currentIndex()).toBe(0);
    service.prev();
    expect(service.currentIndex()).toBe(2); // wrap back
    service.prev();
    expect(service.currentIndex()).toBe(1);
    service.prev();
    expect(service.currentIndex()).toBe(0);
  });
});
