import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { GeriatricProvidersPanelComponent } from './geriatric-providers-panel';
import {
  PhysicianLayerService,
  type PhysicianResult,
} from './physician-layer.service';

function makeResult(
  npi: string,
  medicareBenes: number | null,
  distanceMiles: number,
  overrides: Partial<PhysicianResult['properties']> = {},
): PhysicianResult {
  return {
    type: 'Feature',
    properties: {
      npi,
      name: `Dr ${npi}`,
      taxonomy: '207QG0300X',
      practiceName: 'Practice ' + npi,
      practiceAddress: '1 Main St, Anywhere',
      medicareBenes,
      medicareSuppressed: medicareBenes === null,
      graduationYear: 2000,
      cmsDataYear: 2024,
      distanceMiles,
      ...overrides,
    },
    geometry: { type: 'Point', coordinates: [-71, 42] },
  };
}

class StubPhysicianLayer {
  readonly loaded = signal(true);
  results: PhysicianResult[] = [];

  findWithinRadius(
    _centroid: { lat: number; lng: number },
    _radiusMiles: number,
  ): PhysicianResult[] {
    return this.results;
  }
}

describe('GeriatricProvidersPanelComponent', () => {
  let fixture: ComponentFixture<GeriatricProvidersPanelComponent>;
  let component: GeriatricProvidersPanelComponent;
  let stub: StubPhysicianLayer;

  beforeEach(async () => {
    stub = new StubPhysicianLayer();
    await TestBed.configureTestingModule({
      imports: [GeriatricProvidersPanelComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PhysicianLayerService, useValue: stub },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(GeriatricProvidersPanelComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('centroid', { lat: 42.36, lng: -71.06 });
  });

  it('renders empty state when no providers in radius', () => {
    stub.results = [];
    fixture.detectChanges();

    const empty = fixture.nativeElement.querySelector('.empty');
    expect(empty?.textContent).toContain('No geriatric care providers within 5 miles.');
  });

  it('renders skeleton loading state when layer not loaded', () => {
    stub.loaded.set(false);
    fixture.detectChanges();

    const skeleton = fixture.nativeElement.querySelector('.skeleton');
    expect(skeleton).toBeTruthy();
  });

  it('renders provider rows in default desc order', () => {
    stub.results = [
      makeResult('a', 50, 1.2),
      makeResult('b', 200, 2.5),
      makeResult('c', 100, 3.1),
    ];
    fixture.detectChanges();

    const names = Array.from(
      fixture.nativeElement.querySelectorAll('.provider-name'),
    ).map((el: any) => el.textContent.trim());
    expect(names[0]).toContain('Dr b');
    expect(names[1]).toContain('Dr c');
    expect(names[2]).toContain('Dr a');
  });

  it('toggles ascending when Patients header is clicked', () => {
    stub.results = [
      makeResult('a', 50, 1),
      makeResult('b', 200, 2),
    ];
    fixture.detectChanges();

    const header = fixture.nativeElement.querySelector(
      '.th-patients.sortable',
    ) as HTMLButtonElement;
    header.click();
    fixture.detectChanges();

    const names = Array.from(
      fixture.nativeElement.querySelectorAll('.provider-name'),
    ).map((el: any) => el.textContent.trim());
    expect(names[0]).toContain('Dr a');
    expect(names[1]).toContain('Dr b');
    expect(component.sortDirection()).toBe('asc');
  });

  it('limits to 8 rows initially with Show more (N more) affordance', () => {
    stub.results = Array.from({ length: 12 }, (_, i) =>
      makeResult(`p${i}`, 100 + i, 1 + i),
    );
    fixture.detectChanges();

    let rows = fixture.nativeElement.querySelectorAll('.provider-row');
    expect(rows.length).toBe(8);

    const expand = fixture.nativeElement.querySelector(
      '.expand-toggle',
    ) as HTMLButtonElement;
    expect(expand.textContent).toContain('Show more (4 more)');

    expand.click();
    fixture.detectChanges();

    rows = fixture.nativeElement.querySelectorAll('.provider-row');
    expect(rows.length).toBe(12);

    const collapse = fixture.nativeElement.querySelector(
      '.expand-toggle',
    ) as HTMLButtonElement;
    expect(collapse.textContent).toContain('Show less');
  });

  it('renders NPI link with target=_blank and the registry URL', () => {
    stub.results = [makeResult('1234567890', 100, 1)];
    fixture.detectChanges();

    const link = fixture.nativeElement.querySelector('.provider-name') as HTMLAnchorElement;
    expect(link.target).toBe('_blank');
    expect(link.rel).toContain('noopener');
    expect(link.href).toBe('https://npiregistry.cms.hhs.gov/provider-view/1234567890');
  });

  it('renders em-dash for suppressed Medicare counts', () => {
    stub.results = [makeResult('a', null, 1)];
    fixture.detectChanges();

    const cell = fixture.nativeElement.querySelector('.cell-patients .suppressed');
    expect(cell?.textContent.trim()).toBe('—');
  });

  it('suppressed cell tooltip explains the CMS suppression rule', () => {
    stub.results = [makeResult('a', null, 1)];
    fixture.detectChanges();

    const cell = fixture.nativeElement.querySelector(
      '.cell-patients .suppressed',
    ) as HTMLElement;
    const title = cell.getAttribute('title') ?? '';
    expect(title).toMatch(/suppressed/i);
    expect(title).toMatch(/1.{1,2}10/);
  });

  it('Patients column header reads "Patients"', () => {
    stub.results = [makeResult('a', 100, 1)];
    fixture.detectChanges();

    const header = fixture.nativeElement.querySelector(
      '.th-patients .th-label',
    ) as HTMLElement;
    const text = header.textContent?.replace(/\s+/g, ' ').trim();
    expect(text).toBe('Patients');
  });

  it('Patients header tooltip explains FFS scope and CMS suppression', () => {
    stub.results = [makeResult('a', 100, 1)];
    fixture.detectChanges();

    const header = fixture.nativeElement.querySelector(
      '.th-patients.sortable',
    ) as HTMLButtonElement;
    const title = header.title ?? '';
    expect(title).toMatch(/fee-for-service/i);
    expect(title).toMatch(/medicare advantage/i);
    expect(title).toMatch(/medicaid/i);
    expect(title).toMatch(/commercial/i);
    expect(title).toMatch(/1.{1,2}10/);
  });

  it('changes radius via radius toggle', () => {
    stub.results = [makeResult('a', 100, 1)];
    fixture.detectChanges();

    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('.radius-option'),
    ) as HTMLButtonElement[];
    const fifteenMiBtn = buttons.find((b) => b.textContent?.includes('15'));
    fifteenMiBtn!.click();
    fixture.detectChanges();

    expect(component.radiusMiles()).toBe(15);
  });

  it('resets radius / sort / expanded when centroid input changes', () => {
    stub.results = Array.from({ length: 12 }, (_, i) =>
      makeResult(`p${i}`, 100 + i, 1 + i),
    );
    fixture.detectChanges();

    component.setRadius(15);
    component.toggleSort();
    component.toggleExpanded();
    fixture.detectChanges();

    expect(component.radiusMiles()).toBe(15);
    expect(component.sortDirection()).toBe('asc');
    expect(component.expanded()).toBe(true);

    fixture.componentRef.setInput('centroid', { lat: 35.0, lng: -86.0 });
    fixture.detectChanges();

    expect(component.radiusMiles()).toBe(5);
    expect(component.sortDirection()).toBe('desc');
    expect(component.expanded()).toBe(false);
  });

  it('renders CMS data vintage footer with source attribution', () => {
    stub.results = [makeResult('a', 100, 1, { cmsDataYear: 2023 })];
    fixture.detectChanges();

    const vintage = fixture.nativeElement.querySelector('.cms-vintage');
    const text = vintage?.textContent ?? '';
    expect(text).toContain('2023');
    expect(text).toMatch(/CMS/);
    expect(text).toMatch(/Medicare/);
  });

  it('omits vintage footer when no row carries a cmsDataYear', () => {
    stub.results = [makeResult('a', 100, 1, { cmsDataYear: 0 })];
    fixture.detectChanges();

    const vintage = fixture.nativeElement.querySelector('.cms-vintage');
    expect(vintage).toBeNull();
  });

  it('keeps the radius toggle interactive in the empty state', () => {
    stub.results = [];
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.empty')).toBeTruthy();

    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('.radius-option'),
    ) as HTMLButtonElement[];
    expect(buttons.length).toBe(4);

    const tenMiBtn = buttons.find((b) => b.textContent?.trim() === '10mi');
    tenMiBtn!.click();
    fixture.detectChanges();

    expect(component.radiusMiles()).toBe(10);
    expect(fixture.nativeElement.querySelector('.empty')?.textContent).toContain(
      'within 10 miles',
    );
  });

  it('">15mi" mode appends up to 5 closest providers beyond 15 mi', () => {
    const within = Array.from({ length: 7 }, (_, i) =>
      makeResult(`w${i}`, 100, i + 1),
    );
    const beyond = Array.from({ length: 8 }, (_, i) =>
      makeResult(`b${i}`, 100, 16 + i),
    );
    stub.findWithinRadius = (_c, r) =>
      r >= 16 ? [...within, ...beyond] : within;
    fixture.detectChanges();

    component.setRadius('beyond');
    fixture.detectChanges();

    // 7 within 15mi + 5 beyond cap = 12 total
    expect(component.providers().length).toBe(12);
    const distances = component.providers().map((p) => p.properties.distanceMiles);
    expect(distances.slice(7)).toEqual([16, 17, 18, 19, 20]);
  });

  it('">15mi" mode shows only the 5 closest when nothing is within 15 mi', () => {
    const beyond = Array.from({ length: 10 }, (_, i) =>
      makeResult(`b${i}`, 100, 20 + i),
    );
    stub.findWithinRadius = (_c, r) => (r >= 20 ? beyond : []);
    fixture.detectChanges();

    component.setRadius('beyond');
    fixture.detectChanges();

    expect(component.providers().length).toBe(5);
  });

  it('">15mi" empty state reads "found in this state" when zero providers exist', () => {
    stub.findWithinRadius = () => [];
    fixture.detectChanges();

    component.setRadius('beyond');
    fixture.detectChanges();

    const empty = fixture.nativeElement.querySelector('.empty');
    expect(empty?.textContent).toContain('found in this state');
  });

  it('yearsInPractice returns null for null graduation year and a positive integer otherwise', () => {
    expect(component.yearsInPractice(null)).toBeNull();
    const result = component.yearsInPractice(2000);
    expect(result).toBeGreaterThan(0);
  });
});
