import { ComponentFixture, TestBed } from '@angular/core/testing';
import { OrientationBannerComponent } from './orientation-banner';

function mockMatchMedia(matches: boolean) {
  const listeners: Array<(e: { matches: boolean }) => void> = [];
  const mql = {
    matches,
    addEventListener: vi.fn((_: string, cb: (e: { matches: boolean }) => void) => listeners.push(cb)),
    removeEventListener: vi.fn(),
  };
  window.matchMedia = vi.fn().mockReturnValue(mql) as unknown as typeof window.matchMedia;
  return { mql, fire: (m: boolean) => listeners.forEach((cb) => cb({ matches: m })) };
}

describe('OrientationBannerComponent', () => {
  let fixture: ComponentFixture<OrientationBannerComponent>;
  let component: OrientationBannerComponent;
  const origMatchMedia = window.matchMedia;

  beforeEach(async () => {
    localStorage.clear();

    await TestBed.configureTestingModule({
      imports: [OrientationBannerComponent],
    }).compileComponents();
  });

  afterEach(() => {
    localStorage.clear();
    window.matchMedia = origMatchMedia;
  });

  it('should create', () => {
    mockMatchMedia(false);
    fixture = TestBed.createComponent(OrientationBannerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('should not be visible on landscape/wide viewports', () => {
    mockMatchMedia(false);
    fixture = TestBed.createComponent(OrientationBannerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    expect(component.visible()).toBe(false);
  });

  it('should be visible on portrait narrow viewports', () => {
    mockMatchMedia(true);
    fixture = TestBed.createComponent(OrientationBannerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    expect(component.visible()).toBe(true);
  });

  it('should hide when dismissed and persist to localStorage', () => {
    mockMatchMedia(true);
    fixture = TestBed.createComponent(OrientationBannerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    component.dismiss();
    expect(component.visible()).toBe(false);
    expect(localStorage.getItem('beacon-orientation-dismissed')).toBe('1');
  });

  it('should not show if previously dismissed', () => {
    localStorage.setItem('beacon-orientation-dismissed', '1');
    mockMatchMedia(true);
    fixture = TestBed.createComponent(OrientationBannerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    expect(component.visible()).toBe(false);
  });

  it('should render dismiss button when visible', () => {
    mockMatchMedia(true);
    fixture = TestBed.createComponent(OrientationBannerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    const btn = fixture.nativeElement.querySelector('button');
    expect(btn).toBeTruthy();
    expect(btn.textContent.trim()).toBe('Dismiss');
  });

  it('should hide banner when dismiss button is clicked', () => {
    mockMatchMedia(true);
    fixture = TestBed.createComponent(OrientationBannerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    const btn: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    btn.click();
    fixture.detectChanges();
    expect(component.visible()).toBe(false);
    expect(fixture.nativeElement.querySelector('button')).toBeNull();
  });

  it('should react to orientation changes', () => {
    const { fire } = mockMatchMedia(false);
    fixture = TestBed.createComponent(OrientationBannerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    expect(component.visible()).toBe(false);
    fire(true);
    expect(component.visible()).toBe(true);
  });

  it('respects a stored dismissal flag when an orientation change fires', () => {
    const { fire } = mockMatchMedia(true);
    fixture = TestBed.createComponent(OrientationBannerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    expect(component.visible()).toBe(true);

    localStorage.setItem('beacon-orientation-dismissed', '1');
    fire(true);
    expect(component.visible()).toBe(false);
  });

  it('skips matchMedia setup when API is unavailable', () => {
    const original = window.matchMedia;
    (window as unknown as { matchMedia: undefined }).matchMedia = undefined;
    fixture = TestBed.createComponent(OrientationBannerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    expect(component.visible()).toBe(false);
    window.matchMedia = original;
  });
});
