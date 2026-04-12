import { Component, Input, computed } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import type { FacilityProperties, RadiusMiles } from './facility-layer.service';

@Component({
  selector: 'app-facility-detail',
  standalone: true,
  imports: [DecimalPipe],
  template: `
    <div class="facility-detail">
      <div class="header">
        <a class="facility-name" [href]="searchUrl" target="_blank" rel="noopener">{{ facility.name }} ↗</a>
      </div>
      <a class="address" [href]="mapsUrl" target="_blank" rel="noopener">{{ facility.address }}, {{ facility.city }} {{ facility.zip }} ↗</a>
      <div class="metrics">
        @if (facility.capacity > 0) {
          <div class="metric">
            <span class="metric-label">Capacity</span>
            <span class="metric-value">{{ facility.capacity }}</span>
          </div>
        } @else {
          <div class="metric unknown" title="Capacity is only published in the MA DPH license list. This facility is NPI-only.">
            <span class="metric-label">Capacity</span>
            <span class="metric-value">—</span>
          </div>
        }
        <div class="metric highlight">
          <span class="metric-label">65+ within {{ activeRadiusLabel }}</span>
          <span class="metric-value">{{ activePop | number }}</span>
        </div>
      </div>
      <div class="radius-pops">
        <div class="radius-row">
          <span class="radius-label">5 mi</span>
          <span class="radius-value">{{ facility.pop65plus_5mi | number }}</span>
        </div>
        <div class="radius-row">
          <span class="radius-label">10 mi</span>
          <span class="radius-value">{{ facility.pop65plus_10mi | number }}</span>
        </div>
        <div class="radius-row">
          <span class="radius-label">15 mi</span>
          <span class="radius-value">{{ facility.pop65plus_15mi | number }}</span>
        </div>
      </div>
      @if (facility.npi) {
        <a class="npi-link" [href]="npiUrl" target="_blank" rel="noopener">NPI Registry ↗</a>
      }
    </div>
  `,
  styleUrl: './facility-detail.scss',
})
export class FacilityDetailComponent {
  @Input({ required: true }) facility!: FacilityProperties;
  @Input() activeRadius: RadiusMiles | null = null;

  get activeRadiusLabel(): string {
    return this.activeRadius ? `${this.activeRadius} mi` : '10 mi';
  }

  get searchUrl(): string {
    const q = encodeURIComponent(`${this.facility.name} ${this.facility.city}, MA`);
    return `https://www.google.com/search?q=${q}`;
  }

  get mapsUrl(): string {
    const q = encodeURIComponent(`${this.facility.address}, ${this.facility.city}, MA ${this.facility.zip}`);
    return `https://www.google.com/maps/search/?api=1&query=${q}`;
  }

  get npiUrl(): string {
    return `https://npiregistry.cms.hhs.gov/provider-view/${this.facility.npi}`;
  }

  get activePop(): number {
    const r = this.activeRadius ?? 10;
    if (r === 5) return this.facility.pop65plus_5mi;
    if (r === 15) return this.facility.pop65plus_15mi;
    return this.facility.pop65plus_10mi;
  }
}
