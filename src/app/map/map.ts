import {
  Component,
  ElementRef,
  OnDestroy,
  AfterViewInit,
  ViewChild,
  effect,
} from '@angular/core';
import { MapCoreService } from './map-core.service';
import { PopulationLayerService } from './population-layer.service';
import { FacilityLayerService } from './facility-layer.service';
import { FilterService } from '../filters/filter.service';
import { TractDetailComponent } from './tract-detail';
import { FacilityDetailComponent } from './facility-detail';

@Component({
  selector: 'app-map',
  standalone: true,
  imports: [TractDetailComponent, FacilityDetailComponent],
  template: `
    <div #mapContainer class="map-container"></div>
    @if (populationLayer.selectedTract(); as tract) {
      <app-tract-detail [tract]="tract" />
    }
    @if (facilityLayer.selectedFacility(); as facility) {
      <app-facility-detail [facility]="facility" [activeRadius]="facilityLayer.radiusMiles()" />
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
  ) {
    effect(() => {
      const property = this.filters.activeColorProperty();
      const incomeRange = this.filters.incomeRange();
      this.populationLayer.updateChoropleth(property, incomeRange);
    });

    effect(() => {
      const radius = this.filters.facilityRadius();
      this.facilityLayer.updateRadius(radius);
    });
  }

  ngAfterViewInit(): void {
    const map = this.mapCore.initialize(this.mapContainer.nativeElement);
    map.on('load', () => {
      this.populationLayer.addToMap(map);
      this.facilityLayer.addToMap(map);
    });
  }

  ngOnDestroy(): void {
    this.mapCore.destroy();
  }
}
