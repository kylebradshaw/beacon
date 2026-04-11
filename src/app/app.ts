import { Component, signal, OnInit, OnDestroy } from '@angular/core';
import { ToolbarComponent } from './toolbar/toolbar';
import { MapComponent } from './map/map';

const MIN_WIDTH = 1024;

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [ToolbarComponent, MapComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App implements OnInit, OnDestroy {
  readonly isTooNarrow = signal(false);
  private onResize = () => this.isTooNarrow.set(window.innerWidth < MIN_WIDTH);

  ngOnInit(): void {
    this.onResize();
    window.addEventListener('resize', this.onResize);
  }

  ngOnDestroy(): void {
    window.removeEventListener('resize', this.onResize);
  }
}
