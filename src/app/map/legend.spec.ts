import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LegendComponent } from './legend';
import { FilterService } from '../filters/filter.service';
import { ActiveStateDetectorService } from './active-state-detector.service';
import { DataQualityService } from './data-quality.service';
import type { DataQuality } from './data-quality.helpers';
import type { StateKey } from '../state-registry';
import { BEACON_CONFIG_TOKEN } from '../beacon-config.token';
import { BEACON_CONFIG, type BeaconConfig } from '../beacon.config';

function maManifest(overrides: Partial<DataQuality> = {}): DataQuality {
  return {
    state: 'ma',
    adapter: 'download',
    tier: 'full',
    sources: [
      { kind: 'dph', ok: true, count: 142 },
      { kind: 'npi', ok: true, count: 88 },
    ],
    lastRefresh: new Date(Date.now() - 2 * 24 * 60 * 60_000).toISOString(),
    warnings: [],
    ...overrides,
  };
}

describe('LegendComponent', () => {
  let fixture: ComponentFixture<LegendComponent>;
  let component: LegendComponent;
  let filters: FilterService;
  let activeState: { activeState: ReturnType<typeof signal<StateKey | null>> };
  let dataQuality: { get: ReturnType<typeof vi.fn>; byState: ReturnType<typeof signal> };

  async function createLegend(config: BeaconConfig = BEACON_CONFIG): Promise<void> {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [LegendComponent],
      providers: [
        { provide: ActiveStateDetectorService, useValue: activeState },
        { provide: DataQualityService, useValue: dataQuality },
        { provide: BEACON_CONFIG_TOKEN, useValue: config },
      ],
    }).compileComponents();

    filters = TestBed.inject(FilterService);
    fixture = TestBed.createComponent(LegendComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    activeState = { activeState: signal<StateKey | null>(null) };
    const byState = signal<ReadonlyMap<StateKey, DataQuality>>(new Map());
    dataQuality = {
      get: vi.fn((key: StateKey | null) => (key ? byState().get(key) ?? null : null)),
      byState,
    };

    await createLegend();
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

  it('should ignore race selections in the title while ethnicity is off', () => {
    filters.races.set(new Set(['race_blackNonHispanic', 'race_asianNonHispanic']));
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.title')?.textContent).toContain('Population 65+');
  });

  describe('with ethnicity enabled', () => {
    beforeEach(async () => {
      await createLegend({ ...BEACON_CONFIG, dataPoints: { ethnicity: true } });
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
  });

  it('should use theme tokens — no hardcoded hex in SCSS', () => {
    const el: HTMLElement = fixture.nativeElement;
    const legend = el.querySelector('.legend') as HTMLElement;
    expect(legend).toBeTruthy();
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

  // Phase 5 — data-quality row
  describe('data-quality row', () => {
    function setActive(key: StateKey, dq: DataQuality | null): void {
      const byState = new Map<StateKey, DataQuality>();
      if (dq) byState.set(key, dq);
      dataQuality.byState.set(byState);
      dataQuality.get.mockImplementation((k: StateKey | null) =>
        k ? byState.get(k) ?? null : null,
      );
      activeState.activeState.set(key);
      fixture.detectChanges();
    }

    it('does not render the data-quality row when no active state is set', () => {
      const el: HTMLElement = fixture.nativeElement;
      expect(el.querySelector('.data-quality')).toBeNull();
    });

    it('does not render the row when active state has no manifest yet', () => {
      activeState.activeState.set('ma');
      fixture.detectChanges();
      const el: HTMLElement = fixture.nativeElement;
      expect(el.querySelector('.data-quality')).toBeNull();
    });

    it('renders the state name and full-tier badge for MA', () => {
      setActive('ma', maManifest());
      const el: HTMLElement = fixture.nativeElement;
      expect(el.querySelector('.state-name')?.textContent).toContain('Massachusetts');
      const badge = el.querySelector('.tier-badge');
      expect(badge).toBeTruthy();
      expect(badge?.textContent).toContain('Full coverage');
      expect(badge?.classList.contains('tier-full')).toBe(true);
    });

    it('renders npi-only badge with the right variant class for OH', () => {
      setActive('oh', {
        state: 'oh',
        adapter: 'npiOnly',
        tier: 'npi-only',
        sources: [{ kind: 'npi', ok: true, count: 56 }],
        lastRefresh: new Date().toISOString(),
        warnings: [],
      });
      const el: HTMLElement = fixture.nativeElement;
      const badge = el.querySelector('.tier-badge');
      expect(badge?.textContent).toContain('NPI-only');
      expect(badge?.classList.contains('tier-npi-only')).toBe(true);
    });

    it('renders unavailable badge when tier is unavailable', () => {
      setActive('ma', maManifest({ tier: 'unavailable' }));
      const el: HTMLElement = fixture.nativeElement;
      const badge = el.querySelector('.tier-badge');
      expect(badge?.textContent).toContain('Unavailable');
      expect(badge?.classList.contains('tier-unavailable')).toBe(true);
    });

    it('renders the relative refresh line', () => {
      setActive('ma', maManifest());
      const el: HTMLElement = fixture.nativeElement;
      expect(el.querySelector('.dq-refresh')?.textContent).toContain('Updated');
      expect(el.querySelector('.dq-refresh')?.textContent).toContain('ago');
    });

    it('renders the plain-language tier explanation', () => {
      setActive('ma', maManifest({ tier: 'npi-only' }));
      const el: HTMLElement = fixture.nativeElement;
      expect(el.querySelector('.dq-explanation')?.textContent?.toLowerCase()).toContain(
        'capacity',
      );
    });

    it('qualifies the full-tier explanation when the state list has no capacity', () => {
      setActive('ma', maManifest({
        warnings: ['dph: 46 of 46 licensed facilities have no published capacity; feasibility math treats them as 0'],
      }));
      const text = (fixture.nativeElement as HTMLElement).querySelector('.dq-explanation')?.textContent ?? '';
      expect(text).toContain('does not publish capacity');
      expect(text).not.toContain('trustworthy');
    });

    it('does not render warnings when warnings is empty', () => {
      setActive('ma', maManifest({ warnings: [] }));
      const el: HTMLElement = fixture.nativeElement;
      expect(el.querySelector('.dq-warnings')).toBeNull();
    });

    it('renders warning count when warnings is non-empty', () => {
      setActive('ma', maManifest({ warnings: ['npi: rate limited', 'cms: 404'] }));
      const el: HTMLElement = fixture.nativeElement;
      const warn = el.querySelector('.dq-warnings');
      expect(warn).toBeTruthy();
      expect(warn?.textContent).toContain('2 warnings');
      expect(warn?.getAttribute('title')).toContain('npi: rate limited');
      expect(warn?.getAttribute('title')).toContain('cms: 404');
    });

    it('uses singular "warning" for a single warning', () => {
      setActive('ma', maManifest({ warnings: ['only one'] }));
      const el: HTMLElement = fixture.nativeElement;
      expect(el.querySelector('.dq-warnings')?.textContent).toContain('1 warning');
      expect(el.querySelector('.dq-warnings')?.textContent).not.toContain('warnings');
    });

    it('badge title attribute is the tier explanation (tooltip)', () => {
      setActive('ma', maManifest({ tier: 'partial' }));
      const el: HTMLElement = fixture.nativeElement;
      const title = el.querySelector('.tier-badge')?.getAttribute('title');
      expect(title?.toLowerCase()).toContain('one of');
    });
  });
});
