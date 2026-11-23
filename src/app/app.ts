import { Component } from '@angular/core';
import { ToolbarComponent } from './toolbar/toolbar';
import { MapComponent } from './map/map';
import { OrientationBannerComponent } from './orientation-banner/orientation-banner';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [ToolbarComponent, MapComponent, OrientationBannerComponent],
  templateUrl: './app.html',
  styleUrls: ['./app.scss'],
})
export class App {}
