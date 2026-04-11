import { ComponentFixture, TestBed } from '@angular/core/testing';
import { App } from './app';
import { MapCoreService } from './map/map-core.service';

describe('App', () => {
  let fixture: ComponentFixture<App>;
  let component: App;

  beforeEach(async () => {
    const mockMapCoreService = {
      initialize: vi.fn(),
      destroy: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        { provide: MapCoreService, useValue: mockMapCoreService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(App);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should render the toolbar', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('app-toolbar')).toBeTruthy();
  });

  it('should render the map', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('app-map')).toBeTruthy();
  });
});
