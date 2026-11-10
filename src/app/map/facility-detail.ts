import { Component, Input, Output, EventEmitter } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { HlmOverlayCard } from '../ui/overlay-card';
import type { FacilityProperties, RadiusMiles } from './facility-layer.service';

@Component({
  selector: 'app-facility-detail',
  standalone: true,
  imports: [DecimalPipe, HlmOverlayCard],
  templateUrl: './facility-detail.html',
  styleUrl: './facility-detail.scss',
})
export class FacilityDetailComponent {
  @Input({ required: true }) facility!: FacilityProperties;
  @Input() activeRadius: RadiusMiles | null = null;
  @Output() closed = new EventEmitter<void>();

  get activeRadiusLabel(): string {
    return this.activeRadius ? `${this.activeRadius} mi` : '10 mi';
  }

  private get cityState(): string {
    return this.facility.state ? `${this.facility.city}, ${this.facility.state}` : this.facility.city;
  }

  get searchUrl(): string {
    const q = encodeURIComponent(`${this.facility.name} ${this.cityState}`);
    return `https://www.google.com/search?q=${q}`;
  }

  get mapsUrl(): string {
    const q = encodeURIComponent(`${this.facility.address}, ${this.cityState} ${this.facility.zip}`);
    return `https://www.google.com/maps/search/?api=1&query=${q}`;
  }

  get npiUrl(): string {
    return `https://npiregistry.cms.hhs.gov/provider-view/${this.facility.npi}`;
  }

  /**
   * NPI Registry doesn't publish licensed capacity, so any facility sourced
   * from NPI is treated as capacity-unknown regardless of the numeric value.
   * For the rare DPH/CMS-sourced row with a recorded zero, fall back to the
   * same display so we never paint "0" as a credible capacity.
   */
  get capacityUnknown(): boolean {
    return this.facility.source === 'npi' || this.facility.capacity === 0;
  }

  get capacityUnknownNote(): string {
    if (this.facility.source === 'npi') {
      return 'Capacity is not published by the NPI Registry. Confirm against the state licensure list before pitching.';
    }
    return 'No capacity recorded for this facility. Confirm before pitching.';
  }

  get activePop(): number {
    const r = this.activeRadius ?? 10;
    if (r === 5) return this.facility.pop65plus_5mi;
    if (r === 15) return this.facility.pop65plus_15mi;
    return this.facility.pop65plus_10mi;
  }
}
