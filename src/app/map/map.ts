import {
  Component,
  ElementRef,
  OnDestroy,
  AfterViewInit,
  ViewChild,
  effect,
} from '@angular/core';
import mapboxgl from 'mapbox-gl';
import { MapCoreService } from './map-core.service';
import { PopulationLayerService } from './population-layer.service';
import { FacilityLayerService } from './facility-layer.service';
import { FilterService } from '../filters/filter.service';
import { ActiveStateDetectorService } from './active-state-detector.service';
import { TractDetailComponent } from './tract-detail';
import { FacilityDetailComponent } from './facility-detail';
import { LegendComponent } from './legend';

@Component({
  selector: 'app-map',
  standalone: true,
  imports: [TractDetailComponent, FacilityDetailComponent, LegendComponent],
  template: `
    <div #mapContainer class="map-container"></div>
    <app-legend />
    @if (populationLayer.selectedTract(); as tract) {
      <app-tract-detail [tract]="tract" (closed)="populationLayer.selectedTract.set(null)" />
    }
    @if (facilityLayer.selectedFacility(); as facility) {
      <app-facility-detail [facility]="facility" [activeRadius]="facilityLayer.radiusMiles()" (closed)="facilityLayer.selectedFacility.set(null)" />
    }
  `,
  styleUrl: './map.scss',
})
export class MapComponent implements AfterViewInit, OnDestroy {
  @ViewChild('mapContainer', { static: true }) mapContainer!: ElementRef<HTMLElement>;

  constructor(
    private mapCore: MapCoreService,
    protected populationLayer: PopulationLayerService,
    protected facilityLayer: FacilityLayerService,
    private filters: FilterService,
    private activeStateDetector: ActiveStateDetectorService,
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
  }

  ngAfterViewInit(): void {
    const map = this.mapCore.initialize(this.mapContainer.nativeElement);
    map.on('load', () => {
      this.addLayers(map);
      this.activeStateDetector.attach();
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
    await this.populationLayer.addToMap(map);
    await this.facilityLayer.addToMap(map);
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
