import {
  Component,
  ElementRef,
  OnDestroy,
  AfterViewInit,
  ViewChild,
  effect,
  signal,
} from '@angular/core';
import mapboxgl from 'mapbox-gl';
import { MapCoreService } from './map-core.service';
import { PopulationLayerService } from './population-layer.service';
import { FacilityLayerService } from './facility-layer.service';
import { PhysicianLayerService } from './physician-layer.service';
import { FilterService } from '../filters/filter.service';
import { ActiveStateDetectorService } from './active-state-detector.service';
import { DataQualityService } from './data-quality.service';
import { LOADED_STATE_KEYS } from '../state-registry';
import { TractDetailComponent } from './tract-detail';
import { FacilityDetailComponent } from './facility-detail';
import { LegendComponent } from './legend';
import { MethodologyPanelComponent } from './methodology-panel';

@Component({
  selector: 'app-map',
  standalone: true,
  imports: [TractDetailComponent, FacilityDetailComponent, LegendComponent, MethodologyPanelComponent],
  template: `
    <div #mapContainer class="map-container"></div>
    <app-legend />
    @if (populationLayer.selectedTract(); as tract) {
      <app-tract-detail [tract]="tract" [centroid]="populationLayer.selectedTractCentroid()" (closed)="populationLayer.clearSelection()" (methodologyRequested)="showMethodology.set(true)" />
    }
    @if (facilityLayer.selectedFacility(); as facility) {
      <app-facility-detail [facility]="facility" [activeRadius]="facilityLayer.radiusMiles()" (closed)="facilityLayer.selectedFacility.set(null)" />
    }
    @if (showMethodology()) {
      <app-methodology-panel (closed)="showMethodology.set(false)" />
    }
  `,
  styleUrl: './map.scss',
})
export class MapComponent implements AfterViewInit, OnDestroy {
  @ViewChild('mapContainer', { static: true }) mapContainer!: ElementRef<HTMLElement>;
  readonly showMethodology = signal(false);

  constructor(
    private mapCore: MapCoreService,
    protected populationLayer: PopulationLayerService,
    protected facilityLayer: FacilityLayerService,
    protected physicianLayer: PhysicianLayerService,
    private filters: FilterService,
    private activeStateDetector: ActiveStateDetectorService,
    private dataQuality: DataQualityService,
  ) {
    effect(() => {
      const property = this.filters.activeColorProperty();
      const incomeRange = this.filters.incomeRange();
      const opacity = this.filters.populationOpacity();
      const layerMode = this.filters.layerMode();
      this.populationLayer.updateChoropleth(property, incomeRange, opacity, layerMode);
    });

    effect(() => {
      const radius = this.filters.facilityRadius();
      this.facilityLayer.updateRadius(radius);
    });

    // Active-state-driven lazy load. When the viewport center crosses
    // into a new state (via picker, search-jump, or pan), kick off
    // loadState on each layer service. loadState is idempotent and
    // a no-op for states without published artifacts, so this is safe
    // to fire on every activeState change.
    effect(() => {
      const state = this.activeStateDetector.activeState();
      if (!state) return;
      void this.populationLayer.loadState(state);
      void this.facilityLayer.loadState(state);
      void this.physicianLayer.loadState(state);
      void this.dataQuality.loadState(state);
    });
  }

  ngAfterViewInit(): void {
    const map = this.mapCore.initialize(this.mapContainer.nativeElement);
    map.on('load', () => {
      // Attach detector first so activeState is synchronously known before
      // addLayers seeds the bootstrap. attach() sets activeState from the
      // current viewport center; addLayers reads that signal and only fetches
      // that one state, skipping the unconditional MA+TN bootstrap.
      this.activeStateDetector.attach();
      this.addLayers(map);
    });
    map.on('style.load', () => {
      if (this.populationLayer.isLoaded() || this.facilityLayer.isLoaded()) {
        this.populationLayer.resetLoaded();
        this.facilityLayer.resetLoaded();
        this.addLayers(map);
      }
    });
  }

  private async addLayers(map: mapboxgl.Map): Promise<void> {
    // Seed the bootstrap with the active state when one is detected, otherwise
    // fall back to all LOADED states so the default fit-bounds view (which
    // typically sits *between* loaded-state bboxes) still shows data on first
    // paint. The active-state effect (constructor) handles every subsequent
    // state change, so this seed is sufficient.
    const active = this.activeStateDetector.activeState();
    const seed = active ? [active] : LOADED_STATE_KEYS;
    // Physician data has no Mapbox layer (panel-only); kick off load in parallel.
    void this.physicianLayer.load(seed);
    await this.populationLayer.addToMap(map, seed);
    await this.facilityLayer.addToMap(map, seed);
    this.populationLayer.updateChoropleth(
      this.filters.activeColorProperty(),
      this.filters.incomeRange(),
      this.filters.populationOpacity(),
      this.filters.layerMode(),
    );
    this.facilityLayer.updateRadius(this.filters.facilityRadius());
  }

  ngOnDestroy(): void {
    this.mapCore.destroy();
  }
}
