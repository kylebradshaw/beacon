import { Component, signal, OnInit, OnDestroy } from '@angular/core';

const DISMISSED_KEY = 'beacon-orientation-dismissed';
const MAX_WIDTH = 932;

@Component({
  selector: 'app-orientation-banner',
  standalone: true,
  template: `
    @if (visible()) {
      <div class="fixed bottom-0 left-0 right-0 z-50 flex items-center justify-between gap-3 px-4 py-3 text-sm bg-[var(--card)] border-t border-[var(--border)] text-[var(--foreground)]">
        <span>For the best experience, rotate your device to landscape orientation.</span>
        <button
          (click)="dismiss()"
          class="shrink-0 rounded border border-[var(--border)] bg-[var(--input)] px-3 py-1 text-xs text-[var(--foreground)] hover:border-[var(--ring)]"
        >Dismiss</button>
      </div>
    }
  `,
})
export class OrientationBannerComponent implements OnInit, OnDestroy {
  readonly visible = signal(false);
  private mql: MediaQueryList | null = null;
  private onChange = (e: MediaQueryListEvent) => this.evaluate(e.matches);

  ngOnInit(): void {
    if (localStorage.getItem(DISMISSED_KEY) === '1') return;
    if (typeof window.matchMedia !== 'function') return;
    this.mql = window.matchMedia(`(orientation: portrait) and (max-width: ${MAX_WIDTH}px)`);
    this.visible.set(this.mql.matches);
    this.mql.addEventListener('change', this.onChange);
  }

  ngOnDestroy(): void {
    this.mql?.removeEventListener('change', this.onChange);
  }

  dismiss(): void {
    this.visible.set(false);
    localStorage.setItem(DISMISSED_KEY, '1');
    this.mql?.removeEventListener('change', this.onChange);
  }

  private evaluate(matches: boolean): void {
    if (localStorage.getItem(DISMISSED_KEY) === '1') {
      this.visible.set(false);
      return;
    }
    this.visible.set(matches);
  }
}
