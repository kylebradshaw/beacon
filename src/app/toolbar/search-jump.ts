import { Component, signal, inject, ElementRef, viewChild, computed, HostListener } from '@angular/core';
import { SearchJumpService } from '../map/search-jump.service';

const HISTORY_KEY = 'beacon-search-history';
const MAX_HISTORY = 5;

function loadHistory(): string[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, MAX_HISTORY) : [];
  } catch {
    return [];
  }
}

function saveHistory(history: string[]): void {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, MAX_HISTORY)));
}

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
        role="combobox"
        placeholder="Jump to location..."
        [value]="query()"
        (input)="query.set($any($event.target).value)"
        (keydown.enter)="onSearch()"
        (keydown.arrowDown)="onArrowDown($event)"
        (keydown.arrowUp)="onArrowUp($event)"
        (keydown.escape)="closeList()"
        (focus)="openList()"
        [disabled]="loading()"
        [attr.aria-expanded]="listVisible()"
        aria-autocomplete="list"
        aria-controls="search-history-list"
        [attr.aria-activedescendant]="activeDescendant()"
        spellcheck="false"
        autocomplete="off"
      />
      @if (loading()) {
        <span class="spinner"></span>
      }
      @if (listVisible()) {
        <ul id="search-history-list" class="history-list" role="listbox">
          @for (item of history(); track item; let i = $index) {
            <li
              role="option"
              [id]="'search-history-' + i"
              [class.active]="i === activeIndex()"
              [attr.aria-selected]="i === activeIndex()"
              (pointerdown)="onSelect(item, $event)"
            >
              <svg class="history-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="1 4 1 10 7 10"/>
                <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>
              </svg>
              <span>{{ item }}</span>
            </li>
          }
        </ul>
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

    .history-list {
      position: absolute;
      top: 100%;
      left: 0;
      right: 0;
      margin: 4px 0 0;
      padding: 4px 0;
      list-style: none;
      background: var(--popover);
      border: 1px solid var(--border);
      border-radius: 6px;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
      z-index: 50;
    }

    .history-list li {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 4px 8px;
      font-size: 12px;
      color: var(--foreground);
      cursor: pointer;
      border-radius: 4px;
      margin: 0 4px;

      &:hover, &.active {
        background: var(--accent);
      }
    }

    .history-icon {
      width: 12px;
      height: 12px;
      flex-shrink: 0;
      color: var(--muted-foreground);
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
  readonly history = signal<string[]>(loadHistory());
  readonly showList = signal(false);
  readonly activeIndex = signal(-1);

  readonly listVisible = computed(() => this.showList() && this.history().length > 0);
  readonly activeDescendant = computed(() =>
    this.activeIndex() >= 0 ? `search-history-${this.activeIndex()}` : null,
  );

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const el = this.inputRef()?.nativeElement;
    if (el && !el.closest('.search-jump')?.contains(event.target as Node)) {
      this.closeList();
    }
  }

  openList(): void {
    this.activeIndex.set(-1);
    this.showList.set(true);
  }

  closeList(): void {
    this.showList.set(false);
    this.activeIndex.set(-1);
  }

  onArrowDown(event: Event): void {
    event.preventDefault();
    if (!this.listVisible()) {
      this.openList();
      return;
    }
    const len = this.history().length;
    this.activeIndex.update((i) => (i + 1) % len);
  }

  onArrowUp(event: Event): void {
    event.preventDefault();
    if (!this.listVisible()) return;
    const len = this.history().length;
    this.activeIndex.update((i) => (i <= 0 ? len - 1 : i - 1));
  }

  onSelect(item: string, event: Event): void {
    event.preventDefault();
    this.query.set(item);
    this.closeList();
    this.onSearch();
  }

  private pushHistory(q: string): void {
    const current = this.history().filter((h) => h !== q);
    const next = [q, ...current].slice(0, MAX_HISTORY);
    this.history.set(next);
    saveHistory(next);
  }

  async onSearch(): Promise<void> {
    const q = this.query().trim();
    if (!q) return;

    const idx = this.activeIndex();
    if (this.listVisible() && idx >= 0) {
      const selected = this.history()[idx];
      if (selected) {
        this.query.set(selected);
        this.closeList();
        await this.onSearch();
        return;
      }
    }

    this.closeList();
    this.loading.set(true);
    this.error.set(false);

    try {
      const result = await this.searchJump.resolve(q);
      if (!result) {
        this.error.set(true);
        setTimeout(() => this.error.set(false), 800);
      } else {
        this.pushHistory(q);
        this.query.set('');
        this.inputRef()?.nativeElement.blur();
      }
    } finally {
      this.loading.set(false);
    }
  }
}
