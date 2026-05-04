import { Component, AfterViewInit, ElementRef, viewChildren, signal } from '@angular/core';
import { AuthService } from './auth.service';
import { HlmCardImports } from '../ui/card';
import { HlmButton } from '../ui/button';

const CODE_LENGTH = 8;
const DASH_AFTER = 4;

function parseAccessParam(): string[] {
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('access') ?? '';
  const clean = raw.replace(/-/g, '').toUpperCase().replace(/[^0-9A-F]/g, '');
  const chars = clean.slice(0, CODE_LENGTH).split('');
  while (chars.length < CODE_LENGTH) chars.push('');
  return chars;
}

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [HlmCardImports, HlmButton],
  template: `
    <div class="login-gate">
      <div hlmCard class="login-card">
        <div hlmCardHeader class="login-header">
          <h1 hlmCardTitle class="font-serif text-2xl font-semibold tracking-wide text-foreground">Beacon</h1>
          <p hlmCardDescription class="text-base text-muted-foreground">Enter today's code to continue</p>
        </div>
        <div hlmCardContent>
          <form (submit)="onSubmit($event)" class="flex flex-col gap-3">
            <div class="code-boxes">
              @for (i of boxIndices; track i) {
                @if (i === dashAfter) {
                  <span class="dash">–</span>
                }
                <input
                  #box
                  type="text"
                  maxlength="1"
                  autocomplete="off"
                  autocapitalize="characters"
                  spellcheck="false"
                  inputmode="text"
                  class="code-input"
                  [disabled]="auth.loading()"
                  [value]="digits()[i]"
                  (input)="onInput(i, $event)"
                  (keydown)="onKeydown(i, $event)"
                  (paste)="onPaste($event)"
                  (focus)="onFocus(i)"
                />
              }
            </div>
            <button hlmBtn type="submit" [disabled]="auth.loading() || !isFilled()" class="h-11 text-base font-medium">
              {{ auth.loading() ? 'Verifying\u2026' : 'Enter' }}
            </button>
          </form>
          @if (auth.error(); as errorMsg) {
            <p class="error">{{ errorMsg }}</p>
          }
        </div>
      </div>
    </div>
  `,
  styles: `
    .login-gate {
      display: flex;
      align-items: center;
      justify-content: center;
      height: 100%;
      width: 100%;
      background: var(--background);
      margin-top: 20vh;
      scale: 1.5;
    }

    .login-card {
      text-align: center;
      width: 380px;
      background: transparent;
      border: none;
      box-shadow: none;
    }

    .login-header {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      padding-bottom: 24px;
    }

    .code-boxes {
      display: flex;
      justify-content: center;
      align-items: center;
      gap: 6px;
    }

    .code-input {
      width: 36px;
      height: 44px;
      text-align: center;
      font-size: 18px;
      font-weight: 600;
      font-family: monospace;
      text-transform: uppercase;
      color: var(--foreground);
      background: var(--input);
      border: 1px solid var(--border);
      border-radius: 6px;
      outline: none;
      caret-color: var(--primary);
      transition: border-color 150ms, box-shadow 150ms;

      &:focus {
        border-color: var(--ring);
        box-shadow: 0 0 0 2px color-mix(in srgb, var(--ring) 25%, transparent);
      }

      &:disabled {
        opacity: 0.5;
      }
    }

    .dash {
      font-size: 20px;
      font-weight: 300;
      color: var(--muted-foreground);
      user-select: none;
      margin: 0 2px;
    }

    .error {
      color: var(--destructive);
      font-size: 14px;
      margin-top: 16px;
      margin-bottom: 0;
    }
  `,
})
export class LoginComponent implements AfterViewInit {
  readonly boxIndices = Array.from({ length: CODE_LENGTH }, (_, i) => i);
  readonly dashAfter = DASH_AFTER;
  readonly digits = signal<string[]>(parseAccessParam());

  private boxes = viewChildren<ElementRef<HTMLInputElement>>('box');

  constructor(readonly auth: AuthService) {}

  ngAfterViewInit(): void {
    const prefilled = this.digits();
    const firstEmpty = prefilled.findIndex((d) => !d);
    const focusIdx = firstEmpty === -1 ? CODE_LENGTH - 1 : firstEmpty;
    this.focusBox(focusIdx);

    // Auto-submit if fully prepopulated from query param
    if (firstEmpty === -1 && prefilled.every((d) => d)) {
      this.submit();
    }
  }

  onInput(index: number, event: Event): void {
    const input = event.target as HTMLInputElement;
    const char = input.value.replace(/[^0-9a-fA-F]/g, '').slice(-1);
    this.setDigit(index, char);
    input.value = char;
    if (char && index < CODE_LENGTH - 1) {
      this.focusBox(index + 1);
    } else if (char && index === CODE_LENGTH - 1) {
      this.submit();
    }
  }

  onKeydown(index: number, event: KeyboardEvent): void {
    if (event.key === 'Backspace') {
      const current = this.digits()[index];
      if (current) {
        this.setDigit(index, '');
      } else if (index > 0) {
        this.setDigit(index - 1, '');
        this.focusBox(index - 1);
      }
      event.preventDefault();
    } else if (event.key === 'ArrowLeft' && index > 0) {
      this.focusBox(index - 1);
      event.preventDefault();
    } else if (event.key === 'ArrowRight' && index < CODE_LENGTH - 1) {
      this.focusBox(index + 1);
      event.preventDefault();
    }
  }

  onPaste(event: ClipboardEvent): void {
    event.preventDefault();
    const raw = event.clipboardData?.getData('text') ?? '';
    const clean = raw.replace(/[-\s]/g, '').replace(/[^0-9a-fA-F]/g, '').slice(0, CODE_LENGTH);
    const next = [...this.digits()];
    for (let i = 0; i < CODE_LENGTH; i++) {
      next[i] = clean[i] ?? next[i];
    }
    this.digits.set(next);
    // Sync input values and focus
    const boxes = this.boxes();
    next.forEach((ch, i) => {
      if (boxes[i]) boxes[i].nativeElement.value = ch;
    });
    const focusIdx = Math.min(clean.length, CODE_LENGTH - 1);
    this.focusBox(focusIdx);
    if (clean.length >= CODE_LENGTH) {
      this.submit();
    }
  }

  onFocus(index: number): void {
    const input = this.boxes()[index]?.nativeElement;
    if (input) input.select();
  }

  onSubmit(event: Event): void {
    event.preventDefault();
    this.submit();
  }

  isFilled(): boolean {
    return this.digits().every((d) => d.length === 1);
  }

  private submit(): void {
    if (!this.isFilled()) return;
    const code = this.digits().join('');
    this.auth.login(code);
  }

  private setDigit(index: number, value: string): void {
    const next = [...this.digits()];
    next[index] = value;
    this.digits.set(next);
  }

  private focusBox(index: number): void {
    setTimeout(() => {
      const box = this.boxes()[index]?.nativeElement;
      if (box) {
        box.focus();
        box.select();
      }
    });
  }
}
