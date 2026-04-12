import { Component, signal, OnInit, OnDestroy } from '@angular/core';
import { ToolbarComponent } from './toolbar/toolbar';
import { MapComponent } from './map/map';
import { LoginComponent } from './auth/login';
import { AuthService } from './auth/auth.service';

const MIN_WIDTH = 600;

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [ToolbarComponent, MapComponent, LoginComponent],
  templateUrl: './app.html',
  styleUrls: ['./app.scss'],
})
export class App implements OnInit, OnDestroy {
  readonly isTooNarrow = signal(false);
  private onResize = () => this.isTooNarrow.set(window.innerWidth < MIN_WIDTH);

  constructor(readonly auth: AuthService) {}

  ngOnInit(): void {
    this.onResize();
    window.addEventListener('resize', this.onResize);
  }

  ngOnDestroy(): void {
    window.removeEventListener('resize', this.onResize);
  }
}
