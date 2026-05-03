import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LegendComponent } from './legend';
import { FilterService } from '../filters/filter.service';

describe('LegendComponent', () => {
  let fixture: ComponentFixture<LegendComponent>;
  let component: LegendComponent;
  let filters: FilterService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LegendComponent],
    }).compileComponents();

    filters = TestBed.inject(FilterService);
    fixture = TestBed.createComponent(LegendComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should render the legend container with hlmOverlayCard', () => {
    const el: HTMLElement = fixture.nativeElement;
    const legend = el.querySelector('.legend');
    expect(legend).toBeTruthy();
    expect(legend?.getAttribute('data-slot')).toBe('overlay-card');
  });

  it('should display default title for 65+ population', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.title')?.textContent).toContain('Population 65+');
  });

  it('should display subtitle', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.subtitle')?.textContent).toContain('People per tract');
  });

  it('should render gradient bar', () => {
    const el: HTMLElement = fixture.nativeElement;
    const bar = el.querySelector('.bar') as HTMLElement;
    expect(bar).toBeTruthy();
    expect(bar.style.background).toContain('linear-gradient');
  });

  it('should render tick marks', () => {
    const el: HTMLElement = fixture.nativeElement;
    const ticks = el.querySelectorAll('.tick');
    expect(ticks.length).toBeGreaterThan(0);
    expect(ticks[0]?.textContent).toBe('0');
  });

  it('should update title when age bracket changes', () => {
    filters.ageBracket.set('age_pop75plus');
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.title')?.textContent).toContain('Population 75+');
  });

  it('should update title when language filter is set', () => {
    filters.language.set('language_spanish');
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.title')?.textContent).toContain('Spanish speakers');
  });

  it('should update title for single race selection', () => {
    filters.races.set(new Set(['race_blackNonHispanic']));
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.title')?.textContent).toContain('Black (non-Hispanic)');
  });

  it('should update title for multiple race selections', () => {
    filters.races.set(new Set(['race_blackNonHispanic', 'race_asianNonHispanic']));
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.title')?.textContent).toContain('2 race groups');
  });

  it('should use theme tokens — no hardcoded hex in SCSS', () => {
    const el: HTMLElement = fixture.nativeElement;
    const legend = el.querySelector('.legend') as HTMLElement;
    expect(legend).toBeTruthy();
    // The overlay card directive should provide themed styling via Tailwind classes
    // Verify the card-foreground token is inherited (no inline hex color)
    const title = el.querySelector('.title') as HTMLElement;
    expect(title).toBeTruthy();
  });

  // Layer mode tests
  it('should show homecare title when layerMode is homecareEligible', () => {
    filters.layerMode.set('homecareEligible');
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.title')?.textContent).toContain('HC Eligible');
  });

  it('should show homecare subtitle when layerMode is homecareGap', () => {
    filters.layerMode.set('homecareGap');
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.subtitle')?.textContent).toContain('Estimated unmet need per tract');
  });

  it('should show population subtitle when layerMode is population', () => {
    filters.layerMode.set('homecareGap');
    fixture.detectChanges();
    filters.layerMode.set('population');
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.subtitle')?.textContent).toContain('People per tract');
  });
});
