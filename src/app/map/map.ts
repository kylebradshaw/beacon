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
import { FilterService } from '../filters/filter.service';
import { TractDetailComponent } from './tract-detail';

@Component({
  selector: 'app-map',
  standalone: true,
  imports: [TractDetailComponent],
  template: `
    <div #mapContainer class="map-container"></div>
    @if (populationLayer.selectedTract(); as tract) {
      <app-tract-detail [tract]="tract" />
    }
  `,
  styleUrl: './map.scss',
})
export class MapComponent implements AfterViewInit, OnDestroy {
  @ViewChild('mapContainer', { static: true }) mapContainer!: ElementRef<HTMLElement>;

  constructor(
    private mapCore: MapCoreService,
    protected populationLayer: PopulationLayerService,
    private filters: FilterService,
  ) {
    effect(() => {
      const property = this.filters.activeColorProperty();
      const incomeRange = this.filters.incomeRange();
      this.populationLayer.updateChoropleth(property, incomeRange);
    });
  }

  ngAfterViewInit(): void {
    const map = this.mapCore.initialize(this.mapContainer.nativeElement);
    map.on('load', () => {
      this.populationLayer.addToMap(map);
    });
  }

  ngOnDestroy(): void {
    this.mapCore.destroy();
  }
}
