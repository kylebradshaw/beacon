import { Component, Output, EventEmitter, HostListener } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import {
  NATIONAL_DISABILITY_RATE,
  MEDICARE_UPTAKE,
  CONFIDENCE_BAND,
} from '../estimator-constants';
import { isStateLoaded } from '../state-registry';

@Component({
  selector: 'app-methodology-panel',
  standalone: true,
  imports: [DecimalPipe],
  templateUrl: './methodology-panel.html',
  styleUrl: './methodology-panel.scss',
})
export class MethodologyPanelComponent {
  @Output() closed = new EventEmitter<void>();

  readonly nationalDisabilityRate = NATIONAL_DISABILITY_RATE;
  readonly medicareUptake = MEDICARE_UPTAKE;
  readonly confidenceBand = CONFIDENCE_BAND;
  readonly tennesseeLoaded = isStateLoaded('tn');
  readonly illinoisLoaded = isStateLoaded('il');

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closed.emit();
  }

  onOverlayClick(event: MouseEvent): void {
    if ((event.target as HTMLElement).classList.contains('methodology-overlay')) {
      this.closed.emit();
    }
  }
}
