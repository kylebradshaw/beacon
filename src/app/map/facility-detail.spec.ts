import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FacilityDetailComponent } from './facility-detail';
import type { FacilityProperties } from './facility-layer.service';

const MOCK_FACILITY: FacilityProperties = {
  name: 'Test Adult Day Health',
  address: '123 Main St',
  city: 'Boston',
  zip: '02101',
  capacity: 40,
  pop65plus_5mi: 10000,
  pop65plus_10mi: 30000,
  pop65plus_15mi: 60000,
};

describe('FacilityDetailComponent', () => {
  let fixture: ComponentFixture<FacilityDetailComponent>;
  let component: FacilityDetailComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FacilityDetailComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(FacilityDetailComponent);
    component = fixture.componentInstance;
    component.facility = MOCK_FACILITY;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should display facility name', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.facility-name')?.textContent).toContain('Test Adult Day Health');
  });

  it('should display address', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.address')?.textContent).toContain('123 Main St');
    expect(el.querySelector('.address')?.textContent).toContain('Boston');
  });

  it('should display capacity', () => {
    const el: HTMLElement = fixture.nativeElement;
    const metrics = el.querySelectorAll('.metric-value');
    expect(metrics[0]?.textContent?.trim()).toBe('40');
  });

  it('should default to 10mi radius for active pop', () => {
    expect(component.activePop).toBe(30000);
    expect(component.activeRadiusLabel).toBe('10 mi');
  });

  it('should show 5mi pop when activeRadius is 5', () => {
    component.activeRadius = 5;
    expect(component.activePop).toBe(10000);
    expect(component.activeRadiusLabel).toBe('5 mi');
  });

  it('should show 15mi pop when activeRadius is 15', () => {
    component.activeRadius = 15;
    expect(component.activePop).toBe(60000);
    expect(component.activeRadiusLabel).toBe('15 mi');
  });

  it('should display all three radius population rows', () => {
    const rows = fixture.nativeElement.querySelectorAll('.radius-row');
    expect(rows.length).toBe(3);
  });
});
