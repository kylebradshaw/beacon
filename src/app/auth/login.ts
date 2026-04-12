import { Component } from '@angular/core';
import { AuthService } from './auth.service';
import { HlmCardImports } from '../ui/card';
import { HlmButton } from '../ui/button';
import { HlmInput } from '../ui/input';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [HlmCardImports, HlmButton, HlmInput],
  template: `
    <div class="login-gate">
      <div hlmCard class="login-card">
        <div hlmCardHeader class="login-header">
          <h1 hlmCardTitle class="font-serif text-2xl font-semibold tracking-wide text-foreground">Beacon</h1>
          <p hlmCardDescription class="text-base text-muted-foreground">Enter today's code to continue</p>
        </div>
        <div hlmCardContent>
          <form (submit)="onSubmit($event)" class="flex flex-col gap-3">
            <input
              hlmInput
              #codeInput
              type="text"
              placeholder="BEACON-XXXX-XXXX"
              autocomplete="off"
              [disabled]="auth.loading()"
              class="h-11 text-base"
            />
            <button hlmBtn type="submit" [disabled]="auth.loading()" class="h-11 text-base font-medium">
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
      width: 320px;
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

    .error {
      color: var(--destructive);
      font-size: 14px;
      margin-top: 16px;
      margin-bottom: 0;
    }
  `,
})
export class LoginComponent {
  constructor(readonly auth: AuthService) {}

  onSubmit(event: Event): void {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    const input = form.querySelector('input') as HTMLInputElement;
    const password = input.value.trim();
    if (password) {
      this.auth.login(password);
    }
  }
}
