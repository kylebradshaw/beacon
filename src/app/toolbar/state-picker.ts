import { Component, inject } from '@angular/core';
import { SearchJumpService } from '../map/search-jump.service';
import { ActiveStateDetectorService } from '../map/active-state-detector.service';
import {
  ALL_STATE_KEYS,
  STATE_REGISTRY,
  type StateKey,
} from '../state-registry';

export interface StatePickerOption {
  key: StateKey;
  name: string;
}

export function buildStateOptions(): StatePickerOption[] {
  return ALL_STATE_KEYS
    .map((key) => ({ key, name: STATE_REGISTRY[key].name }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function isValidStateKey(value: string): value is StateKey {
  return (ALL_STATE_KEYS as readonly string[]).includes(value);
}

@Component({
  selector: 'app-state-picker',
  standalone: true,
  template: `
    <label class="state-picker">
      <span class="visually-hidden">Jump to state</span>
      <select
        class="state-select"
        [value]="activeState() ?? ''"
        (change)="onChange($any($event.target).value)"
        aria-label="Jump to state"
      >
        <option value="" disabled>State…</option>
        @for (s of states; track s.key) {
          <option [value]="s.key">{{ s.name }}</option>
        }
      </select>
      <svg class="chevron" viewBox="0 0 10 6" fill="none" aria-hidden="true">
        <path d="M0 0l5 6 5-6z" fill="currentColor" />
      </svg>
    </label>
  `,
  styles: `
    .state-picker {
      position: relative;
      display: inline-flex;
      align-items: center;
      flex-shrink: 0;
    }

    .state-select {
      appearance: none;
      background: var(--input);
      border: 1px solid var(--border);
      border-radius: 6px;
      color: var(--foreground);
      font-size: 12px;
      height: 28px;
      padding: 0 24px 0 10px;
      cursor: pointer;
      max-width: 180px;
      outline: none;
      transition: border-color 150ms, box-shadow 150ms;

      &:hover {
        border-color: var(--ring);
      }

      &:focus-visible {
        border-color: var(--ring);
        box-shadow: 0 0 0 2px color-mix(in srgb, var(--ring) 25%, transparent);
      }
    }

    .chevron {
      position: absolute;
      right: 8px;
      width: 10px;
      height: 6px;
      opacity: 0.5;
      pointer-events: none;
    }

    .visually-hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }
  `,
})
export class StatePickerComponent {
  private searchJump = inject(SearchJumpService);
  private detector = inject(ActiveStateDetectorService);

  readonly states = buildStateOptions();
  readonly activeState = this.detector.activeState;

  async onChange(value: string): Promise<void> {
    if (!isValidStateKey(value)) return;
    await this.searchJump.resolve(value);
  }
}
