import {
  Component,
  ElementRef,
  OnDestroy,
  AfterViewInit,
  ViewChild,
} from '@angular/core';
import { MapCoreService } from './map-core.service';
import { PopulationLayerService } from './population-layer.service';

@Component({
  selector: 'app-map',
  standalone: true,
  template: '<div #mapContainer class="map-container"></div>',
  styleUrl: './map.scss',
})
export class MapComponent implements AfterViewInit, OnDestroy {
  @ViewChild('mapContainer', { static: true }) mapContainer!: ElementRef<HTMLElement>;

  constructor(
    private mapCore: MapCoreService,
    private populationLayer: PopulationLayerService,
  ) {}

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
