import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MethodologyPanelComponent } from './methodology-panel';
import {
  NATIONAL_DISABILITY_RATE,
  MEDICARE_UPTAKE,
  CONFIDENCE_BAND,
} from '../estimator-constants';

describe('MethodologyPanelComponent', () => {
  let fixture: ComponentFixture<MethodologyPanelComponent>;
  let component: MethodologyPanelComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MethodologyPanelComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(MethodologyPanelComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should render panel with methodology header', () => {
    const el: HTMLElement = fixture.nativeElement;
    const header = el.querySelector('.panel-header h2');
    expect(header?.textContent).toBe('Methodology');
  });

  it('should display formulas section with three formulas', () => {
    const el: HTMLElement = fixture.nativeElement;
    const formulas = el.querySelectorAll('.formula');
    expect(formulas.length).toBe(3);
  });

  it('should reference the exact estimator constants', () => {
    expect(component.nationalDisabilityRate).toBe(NATIONAL_DISABILITY_RATE);
    expect(component.medicareUptake).toBe(MEDICARE_UPTAKE);
    expect(component.confidenceBand).toBe(CONFIDENCE_BAND);
  });

  it('should display the national disability rate in the template', () => {
    const el: HTMLElement = fixture.nativeElement;
    const content = el.textContent;
    expect(content).toContain('0.46');
  });

  it('should display the Medicare uptake rate in the template', () => {
    const el: HTMLElement = fixture.nativeElement;
    const content = el.textContent;
    expect(content).toContain('0.94');
  });

  it('should display confidence band percentage', () => {
    const el: HTMLElement = fixture.nativeElement;
    const content = el.textContent;
    expect(content).toContain('25%');
  });

  it('should render data sources section', () => {
    const el: HTMLElement = fixture.nativeElement;
    const content = el.textContent;
    expect(content).toContain('ACS Table B18101');
    expect(content).toContain('CMS Geographic Variation PUF');
    expect(content).toContain('CMS Home Health Compare');
  });

  it('should render per-state provenance', () => {
    const el: HTMLElement = fixture.nativeElement;
    const content = el.textContent;
    expect(content).toContain('Massachusetts');
  });

  it('should render the Illinois provenance bullet while IL is loaded', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(component.illinoisLoaded).toBe(true);
    expect(el.textContent).toContain('Illinois:');
    expect(el.textContent).toContain('Illinois Department on Aging');
  });

  it('should omit the Illinois provenance bullet when IL is not loaded', () => {
    const ilFixture = TestBed.createComponent(MethodologyPanelComponent);
    (ilFixture.componentInstance as { illinoisLoaded: boolean }).illinoisLoaded = false;
    ilFixture.detectChanges();
    expect((ilFixture.nativeElement as HTMLElement).textContent).not.toContain('Illinois:');
  });

  it('should omit the Tennessee provenance bullet while TN is disabled', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(component.tennesseeLoaded).toBe(false);
    expect(el.textContent).not.toContain('Tennessee');
  });

  it('should render the Tennessee provenance bullet while TN is loaded', () => {
    const tnFixture = TestBed.createComponent(MethodologyPanelComponent);
    (tnFixture.componentInstance as { tennesseeLoaded: boolean }).tennesseeLoaded = true;
    tnFixture.detectChanges();
    const el: HTMLElement = tnFixture.nativeElement;
    expect(el.textContent).toContain('Tennessee');
    expect(el.textContent).toContain('TennCare CHOICES program is not separately counted');
  });

  it('should render caveats section without the TennCare caveat while TN is disabled', () => {
    const el: HTMLElement = fixture.nativeElement;
    const content = el.textContent;
    expect(content).toContain('estimates');
    expect(content).toContain('Family and unpaid caregivers are excluded');
    expect(content).not.toContain('TennCare');
  });

  it('should emit closed on Escape keydown', () => {
    let emitted = false;
    component.closed.subscribe(() => (emitted = true));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(emitted).toBe(true);
  });

  it('should emit closed when overlay is clicked', () => {
    let emitted = false;
    component.closed.subscribe(() => (emitted = true));
    const el: HTMLElement = fixture.nativeElement;
    const overlay = el.querySelector<HTMLElement>('.methodology-overlay')!;
    overlay.click();
    expect(emitted).toBe(true);
  });

  it('should not emit closed when panel content is clicked', () => {
    let emitted = false;
    component.closed.subscribe(() => (emitted = true));
    const el: HTMLElement = fixture.nativeElement;
    const panel = el.querySelector<HTMLElement>('.methodology-panel')!;
    panel.click();
    expect(emitted).toBe(false);
  });

  it('should emit closed when close button is clicked', () => {
    let emitted = false;
    component.closed.subscribe(() => (emitted = true));
    const el: HTMLElement = fixture.nativeElement;
    const btn = el.querySelector<HTMLButtonElement>('.close-btn')!;
    btn.click();
    expect(emitted).toBe(true);
  });

  it('should have a close button with accessible label', () => {
    const el: HTMLElement = fixture.nativeElement;
    const btn = el.querySelector('.close-btn');
    expect(btn?.getAttribute('aria-label')).toBe('Close methodology panel');
  });
});
