import { Component, signal, inject, ElementRef, viewChild } from '@angular/core';
import { SearchJumpService } from '../map/search-jump.service';

@Component({
  selector: 'app-search-jump',
  standalone: true,
  template: `
    <div class="search-jump" [class.error]="error()">
      <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="11" cy="11" r="8"/>
        <line x1="21" y1="21" x2="16.65" y2="16.65"/>
      </svg>
      <input
        #inputEl
        type="text"
        placeholder="Jump to location..."
        [value]="query()"
        (input)="query.set($any($event.target).value)"
        (keydown.enter)="onSearch()"
        [disabled]="loading()"
        spellcheck="false"
        autocomplete="off"
      />
      @if (loading()) {
        <span class="spinner"></span>
      }
    </div>
  `,
  styles: `
    .search-jump {
      position: relative;
      display: flex;
      align-items: center;
      flex-shrink: 0;
    }

    .search-icon {
      position: absolute;
      left: 8px;
      width: 14px;
      height: 14px;
      color: var(--muted-foreground);
      pointer-events: none;
    }

    input {
      height: 28px;
      width: 180px;
      padding: 0 8px 0 28px;
      font-size: 12px;
      color: var(--foreground);
      background: var(--input);
      border: 1px solid var(--border);
      border-radius: 6px;
      outline: none;
      transition: border-color 150ms, box-shadow 150ms;

      &::placeholder {
        color: var(--muted-foreground);
      }

      &:focus {
        border-color: var(--ring);
        box-shadow: 0 0 0 2px color-mix(in srgb, var(--ring) 25%, transparent);
      }

      &:disabled {
        opacity: 0.5;
      }
    }

    .error input {
      border-color: var(--destructive, #ef4444);
      animation: shake 300ms ease-out;
    }

    .spinner {
      position: absolute;
      right: 8px;
      width: 12px;
      height: 12px;
      border: 2px solid var(--muted-foreground);
      border-top-color: transparent;
      border-radius: 50%;
      animation: spin 600ms linear infinite;
    }

    @keyframes spin {
      to { transform: rotate(360deg); }
    }

    @keyframes shake {
      0%, 100% { transform: translateX(0); }
      25% { transform: translateX(-4px); }
      75% { transform: translateX(4px); }
    }
  `,
})
export class SearchJumpComponent {
  private searchJump = inject(SearchJumpService);
  private inputRef = viewChild<ElementRef<HTMLInputElement>>('inputEl');

  readonly query = signal('');
  readonly loading = signal(false);
  readonly error = signal(false);

  async onSearch(): Promise<void> {
    const q = this.query().trim();
    if (!q) return;

    this.loading.set(true);
    this.error.set(false);

    try {
      const result = await this.searchJump.resolve(q);
      if (!result) {
        this.error.set(true);
        setTimeout(() => this.error.set(false), 800);
      } else {
        this.query.set('');
        this.inputRef()?.nativeElement.blur();
      }
    } finally {
      this.loading.set(false);
    }
  }
}
