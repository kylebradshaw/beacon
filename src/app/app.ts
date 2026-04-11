import { Component } from '@angular/core';
import { ToolbarComponent } from './toolbar/toolbar';
import { MapComponent } from './map/map';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [ToolbarComponent, MapComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {}
