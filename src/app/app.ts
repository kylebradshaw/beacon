import { Component } from '@angular/core';
import { ToolbarComponent } from './toolbar/toolbar';
import { MapComponent } from './map/map';
import { LoginComponent } from './auth/login';
import { AuthService } from './auth/auth.service';
import { OrientationBannerComponent } from './orientation-banner/orientation-banner';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [ToolbarComponent, MapComponent, LoginComponent, OrientationBannerComponent],
  templateUrl: './app.html',
  styleUrls: ['./app.scss'],
})
export class App {
  constructor(readonly auth: AuthService) {}
}
