import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { PhysicianLayerService, type PhysicianResult } from './physician-layer.service';
import {
  BEYOND_BASE_MILES,
  BEYOND_EXTRA_CAP,
  COLLAPSED_LIMIT,
  DEFAULT_RADIUS,
  DEFAULT_SORT,
  RADIUS_OPTIONS,
  type RadiusOption,
  type SortDirection,
  radiusOptionLabel,
  sortProviders,
  topN,
} from './geriatric-providers-panel.helpers';

@Component({
  selector: 'app-geriatric-providers-panel',
  standalone: true,
  imports: [DecimalPipe],
  templateUrl: './geriatric-providers-panel.html',
  styleUrl: './geriatric-providers-panel.scss',
})
export class GeriatricProvidersPanelComponent {
  readonly centroid = input.required<{ lat: number; lng: number }>();

  readonly radiusMiles = signal<RadiusOption>(DEFAULT_RADIUS);
  readonly sortDirection = signal<SortDirection>(DEFAULT_SORT);
  readonly expanded = signal(false);

  readonly radiusOptions = RADIUS_OPTIONS;
  readonly collapsedLimit = COLLAPSED_LIMIT;
  readonly radiusLabel = radiusOptionLabel;

  private readonly layer = inject(PhysicianLayerService);
  readonly loaded = this.layer.loaded;

  constructor() {
    // Reset radius / sort / expanded whenever the parent feeds a different centroid.
    effect(() => {
      this.centroid();
      this.radiusMiles.set(DEFAULT_RADIUS);
      this.sortDirection.set(DEFAULT_SORT);
      this.expanded.set(false);
    });
  }

  readonly providers = computed<PhysicianResult[]>(() => {
    if (!this.loaded()) return [];
    const c = this.centroid();
    const r = this.radiusMiles();
    if (r !== 'beyond') return this.layer.findWithinRadius(c, r);
    const within = this.layer.findWithinRadius(c, BEYOND_BASE_MILES);
    const all = this.layer.findWithinRadius(c, Number.POSITIVE_INFINITY);
    return [...within, ...all.slice(within.length, within.length + BEYOND_EXTRA_CAP)];
  });

  readonly sortedProviders = computed(() =>
    sortProviders(this.providers(), this.sortDirection()),
  );

  readonly visibleProviders = computed(() =>
    this.expanded()
      ? this.sortedProviders()
      : topN(this.sortedProviders(), this.collapsedLimit),
  );

  readonly hiddenCount = computed(() =>
    Math.max(0, this.sortedProviders().length - this.collapsedLimit),
  );

  readonly cmsDataYear = computed(() => {
    const first = this.sortedProviders().find((r) => r.properties.cmsDataYear);
    return first ? first.properties.cmsDataYear : null;
  });

  setRadius(r: RadiusOption): void {
    this.radiusMiles.set(r);
    this.expanded.set(false);
  }

  toggleSort(): void {
    this.sortDirection.update((d) => (d === 'desc' ? 'asc' : 'desc'));
  }

  toggleExpanded(): void {
    this.expanded.update((v) => !v);
  }

  yearsInPractice(graduationYear: number | null): number | null {
    if (!graduationYear) return null;
    return new Date().getFullYear() - graduationYear;
  }

  npiUrl(npi: string): string {
    return `https://npiregistry.cms.hhs.gov/provider-view/${npi}`;
  }
}
