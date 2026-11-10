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

  it('npiUrl builds a CMS NPI Registry URL for the facility', () => {
    component.facility = { ...MOCK_FACILITY, npi: '1234567890' } as FacilityProperties;
    expect(component.npiUrl).toBe('https://npiregistry.cms.hhs.gov/provider-view/1234567890');
  });

  it('search and maps links use the facility state', () => {
    component.facility = {
      ...MOCK_FACILITY,
      name: 'ESSE Adult Day Care Center',
      address: '515 S Wheaton Ave',
      city: 'Wheaton',
      zip: '60187',
      state: 'IL',
    };
    expect(decodeURIComponent(component.searchUrl)).toBe(
      'https://www.google.com/search?q=ESSE Adult Day Care Center Wheaton, IL',
    );
    expect(decodeURIComponent(component.mapsUrl)).toBe(
      'https://www.google.com/maps/search/?api=1&query=515 S Wheaton Ave, Wheaton, IL 60187',
    );
  });

  it('search and maps links omit the state when it is unknown', () => {
    expect(decodeURIComponent(component.searchUrl)).toBe('https://www.google.com/search?q=Test Adult Day Health Boston');
    expect(decodeURIComponent(component.mapsUrl)).toBe(
      'https://www.google.com/maps/search/?api=1&query=123 Main St, Boston 02101',
    );
  });

  it('should render with overlay card data-slot', () => {
    const el: HTMLElement = fixture.nativeElement;
    const card = el.querySelector('[data-slot="overlay-card"]');
    expect(card).toBeTruthy();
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

  it('should have a close button', () => {
    const el: HTMLElement = fixture.nativeElement;
    const btn = el.querySelector('.close-btn');
    expect(btn).toBeTruthy();
    expect(btn?.getAttribute('aria-label')).toBe('Close facility detail');
  });

  it('should emit closed when close button is clicked', () => {
    let emitted = false;
    component.closed.subscribe(() => (emitted = true));
    const el: HTMLElement = fixture.nativeElement;
    const btn = el.querySelector<HTMLButtonElement>('.close-btn');
    btn?.click();
    expect(emitted).toBe(true);
  });

  it('should render highlight metric for 65+ population', () => {
    const el: HTMLElement = fixture.nativeElement;
    const highlight = el.querySelector('.metric.highlight');
    expect(highlight).toBeTruthy();
    expect(highlight?.textContent).toContain('65+');
  });

  describe('capacity unknown — NPI-only / source-driven', () => {
    function freshFixtureWith(facility: FacilityProperties): ComponentFixture<FacilityDetailComponent> {
      const f = TestBed.createComponent(FacilityDetailComponent);
      f.componentInstance.facility = facility;
      f.detectChanges();
      return f;
    }

    it('renders the unknown branch when source is npi, even with non-zero capacity', () => {
      // shouldn't appear — NPI doesn't publish capacity
      const f = freshFixtureWith({ ...MOCK_FACILITY, source: 'npi', capacity: 30 });
      const el: HTMLElement = f.nativeElement;
      const unknown = el.querySelector('.metric.unknown');
      expect(unknown).toBeTruthy();
      expect(unknown?.querySelector('.metric-value')?.textContent?.trim()).toBe('—');
      expect(unknown?.getAttribute('title')?.toLowerCase()).toContain('npi registry');
    });

    it('renders the unknown branch when capacity is 0 and source is unset', () => {
      const f = freshFixtureWith({ ...MOCK_FACILITY, capacity: 0 });
      expect(f.nativeElement.querySelector('.metric.unknown')).toBeTruthy();
    });

    it('uses an NPI-specific tooltip when source is npi', () => {
      component.facility = { ...MOCK_FACILITY, source: 'npi', capacity: 0 };
      expect(component.capacityUnknown).toBe(true);
      expect(component.capacityUnknownNote.toLowerCase()).toContain('npi registry');
    });

    it('uses a generic tooltip when capacity is 0 and source is not npi', () => {
      component.facility = { ...MOCK_FACILITY, capacity: 0 };
      expect(component.capacityUnknown).toBe(true);
      expect(component.capacityUnknownNote.toLowerCase()).not.toContain('npi registry');
    });

    it('renders the credible-capacity branch for dph-sourced facility with capacity', () => {
      component.facility = { ...MOCK_FACILITY, source: 'dph', capacity: 40 };
      fixture.detectChanges();
      const el: HTMLElement = fixture.nativeElement;
      expect(el.querySelector('.metric.unknown')).toBeNull();
      expect(el.querySelector('.metric-value')?.textContent?.trim()).toBe('40');
    });
  });
});
