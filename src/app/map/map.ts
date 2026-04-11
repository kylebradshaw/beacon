import {
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
  AfterViewInit,
} from '@angular/core';
import { MapCoreService } from './map-core.service';

@Component({
  selector: 'app-map',
  standalone: true,
  template: '<div #mapContainer class="map-container"></div>',
  styleUrl: './map.scss',
})
export class MapComponent implements AfterViewInit, OnDestroy {
  @ViewChild('mapContainer', { static: true }) mapContainer!: ElementRef<HTMLElement>;

  constructor(private mapCore: MapCoreService) {}

  ngAfterViewInit(): void {
    this.mapCore.initialize(this.mapContainer.nativeElement);
  }

  ngOnDestroy(): void {
    this.mapCore.destroy();
  }
}
