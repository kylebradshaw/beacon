import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TractDetailComponent, type TractProperties } from './tract-detail';
import { PhysicianLayerService } from './physician-layer.service';

class StubPhysicianLayer {
  readonly loaded = signal(false);
  findWithinRadius() { return []; }
}

const SAMPLE_TRACT: TractProperties = {
  geoid: '25025000201',
  name: 'Census Tract 2.01, Suffolk County',
  totalPop: 3842,
  age_pop65plus: 654,
  age_pop70plus: 420,
  age_pop75plus: 265,
  age_pop80plus: 130,
  age_pop85plus: 45,
  income_median: 78500,
  poverty_total: 3842,
  poverty_totalInPoverty: 420,
  poverty_pop65plusInPoverty: 85,
  housing_medianGrossRent: 1850,
  housing_medianHomeValue: 425000,
  race_total: 3842,
  race_whiteNonHispanic: 2100,
  race_blackNonHispanic: 650,
  race_asianNonHispanic: 580,
  race_hispanicLatino: 380,
  language_total: 3600,
  language_englishOnly: 2200,
  language_spanish: 320,
  language_frenchHaitianCajun: 85,
  language_russianPolishSlavic: 45,
  language_otherIndoEuropean: 120,
  language_chinese: 410,
  language_vietnamese: 95,
  language_tagalog: 30,
  language_otherAsianPacific: 55,
  language_arabic: 40,
  areaLandSqMi: 0.18,
  pop65plusDensity: 3633,
  homecareEligible: 301,
  homecareReceiving: 62,
  homecareGap: 239,
  homecareConfidenceLow: 179,
  homecareConfidenceHigh: 299,
  homecareMissingFields: '',
};

describe('TractDetailComponent', () => {
  let fixture: ComponentFixture<TractDetailComponent>;
  let component: TractDetailComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TractDetailComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PhysicianLayerService, useValue: new StubPhysicianLayer() },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TractDetailComponent);
    component = fixture.componentInstance;
    component.tract = SAMPLE_TRACT;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should render with overlay card data-slot', () => {
    const el: HTMLElement = fixture.nativeElement;
    const card = el.querySelector('[data-slot="overlay-card"]');
    expect(card).toBeTruthy();
  });

  it('should display tract name abbreviated', () => {
    expect(component.tractLabel).toBe('Tract 2.01, Suffolk County');
  });

  it('should render the tract name in the header', () => {
    const el: HTMLElement = fixture.nativeElement;
    const name = el.querySelector('.tract-name');
    expect(name?.textContent).toContain('Tract 2.01');
  });

  it('should render total population in age distribution header', () => {
    const el: HTMLElement = fixture.nativeElement;
    const labels = Array.from(el.querySelectorAll('.section-label'));
    const ageLabel = labels.find((l) => l.textContent?.includes('Age Distribution'));
    expect(ageLabel?.textContent).toContain('pop. 3,842');
  });

  it('should render age distribution rows', () => {
    const el: HTMLElement = fixture.nativeElement;
    const rows = el.querySelectorAll('.bar-row');
    expect(rows.length).toBeGreaterThanOrEqual(5);
  });

  it('should return correct age population', () => {
    expect(component.getAgePop('age_pop65plus')).toBe(654);
    expect(component.getAgePop('age_pop85plus')).toBe(45);
  });

  it('should compute top languages sorted by count', () => {
    const top = component.topLanguages;
    expect(top.length).toBe(5);
    expect(top[0].label).toBe('Chinese');
    expect(top[0].count).toBe(410);
    expect(top[1].label).toBe('Spanish');
    expect(top[1].count).toBe(320);
  });

  it('should format income correctly', () => {
    expect(component.formatIncome(78500)).toBe('$79k');
    expect(component.formatIncome(500)).toBe('$500');
  });

  it('should render median income metric', () => {
    const el: HTMLElement = fixture.nativeElement;
    const metrics = el.querySelectorAll('.metric-value');
    const incomeMetric = metrics[0];
    expect(incomeMetric?.textContent).toContain('$79k');
  });

  it('should render area and density metrics', () => {
    const el: HTMLElement = fixture.nativeElement;
    const metrics = el.querySelectorAll('.metric-value');
    expect(metrics[1]?.textContent).toContain('0.2');
    expect(metrics[2]?.textContent).toContain('3,633');
  });

  it('should have a close button', () => {
    const el: HTMLElement = fixture.nativeElement;
    const btn = el.querySelector('.close-btn');
    expect(btn).toBeTruthy();
    expect(btn?.getAttribute('aria-label')).toBe('Close tract detail');
  });

  it('should emit closed when close button is clicked', () => {
    let emitted = false;
    component.closed.subscribe(() => (emitted = true));
    const el: HTMLElement = fixture.nativeElement;
    const btn = el.querySelector<HTMLButtonElement>('.close-btn');
    btn?.click();
    expect(emitted).toBe(true);
  });

  it('should render homecare utilization section', () => {
    const el: HTMLElement = fixture.nativeElement;
    const section = el.querySelector('.homecare-metrics');
    expect(section).toBeTruthy();
  });

  it('should display homecare eligible, receiving, and gap values', () => {
    const el: HTMLElement = fixture.nativeElement;
    const rows = el.querySelectorAll('.homecare-value');
    expect(rows.length).toBe(3);
    expect(rows[0]?.textContent).toContain('301');
    expect(rows[1]?.textContent).toContain('62');
    // Gap displayed as percentage: 239/301 * 100 = 79.4%
    expect(rows[2]?.textContent).toContain('79.4%');
  });

  it('should display ? for null homecare values', async () => {
    component.tract = {
      ...SAMPLE_TRACT,
      homecareEligible: null,
      homecareReceiving: null,
      homecareGap: null,
      homecareConfidenceLow: null,
      homecareConfidenceHigh: null,
    };
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const unknowns = el.querySelectorAll('.homecare-unknown');
    expect(unknowns.length).toBe(3);
  });

  it('should render View methodology link', () => {
    const el: HTMLElement = fixture.nativeElement;
    const link = el.querySelector('.methodology-link');
    expect(link).toBeTruthy();
    expect(link?.textContent).toContain('View methodology');
  });

  it('should emit methodologyRequested when link is clicked', () => {
    let emitted = false;
    component.methodologyRequested.subscribe(() => (emitted = true));
    const el: HTMLElement = fixture.nativeElement;
    const link = el.querySelector<HTMLButtonElement>('.methodology-link')!;
    link.click();
    expect(emitted).toBe(true);
  });

  it('gapPercent is 0 when homecareEligible is null/zero', () => {
    component.tract = { ...component.tract, homecareEligible: null } as any;
    expect(component.gapPercent).toBe(0);
  });

  it('gapPercent is 0 when homecareGap is null', () => {
    component.tract = { ...component.tract, homecareGap: null } as any;
    expect(component.gapPercent).toBe(0);
  });

  it('gapPercent divides gap by eligible × 100 when both present', () => {
    component.tract = {
      ...component.tract,
      homecareEligible: 200,
      homecareGap: 50,
    } as any;
    expect(component.gapPercent).toBeCloseTo(25, 5);
  });

  it('formatIncome returns dollar amount under $1k as plain', () => {
    expect(component.formatIncome(950)).toBe('$950');
    expect(component.formatIncome(2400)).toBe('$2k');
  });
});
