import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MapComponent } from './map';
import { MapCoreService } from './map-core.service';

describe('MapComponent', () => {
  let fixture: ComponentFixture<MapComponent>;
  let component: MapComponent;
  let mockMapCoreService: { initialize: ReturnType<typeof vi.fn>; destroy: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    mockMapCoreService = {
      initialize: vi.fn(),
      destroy: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [MapComponent],
      providers: [
        { provide: MapCoreService, useValue: mockMapCoreService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(MapComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should initialize map on view init', () => {
    fixture.detectChanges();
    expect(mockMapCoreService.initialize).toHaveBeenCalledWith(
      expect.any(HTMLElement)
    );
  });

  it('should destroy map on component destroy', () => {
    fixture.detectChanges();
    component.ngOnDestroy();
    expect(mockMapCoreService.destroy).toHaveBeenCalled();
  });
});
