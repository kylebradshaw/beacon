import { Component } from '@angular/core';
import { AuthService } from './auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  template: `
    <div class="login-gate">
      <div class="login-content">
        <h1 class="playfair-display-regular">Beacon</h1>
        <p>Enter today's code to continue</p>
        <form (submit)="onSubmit($event)">
          <input
            #codeInput
            type="text"
            placeholder="BEACON-XXXX-XXXX"
            autocomplete="off"
            [disabled]="auth.loading()"
          />
          <button type="submit" [disabled]="auth.loading()">
            {{ auth.loading() ? 'Verifying…' : 'Enter' }}
          </button>
        </form>
        @if (auth.error(); as errorMsg) {
          <p class="error">{{ errorMsg }}</p>
        }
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
      background: #0f0f23;
      margin-top: 20vh;
      scale: 1.5;
    }

    .login-content {
      text-align: center;
      width: 320px;

      h1 {
        font-size: 32px;
        font-weight: 600;
        letter-spacing: 1px;
        color: #e0e0e0;
        margin-bottom: 8px;
      }

      p {
        font-size: 16px;
        color: rgba(255, 255, 255, 0.5);
        margin-bottom: 24px;
      }

      form {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }

      input {
        padding: 12px 16px;
        border-radius: 6px;
        border: 1px solid rgba(255, 255, 255, 0.15);
        background: rgba(255, 255, 255, 0.05);
        color: #e0e0e0;
        font-size: 16px;
        outline: none;
        transition: border-color 0.15s;

        &:focus {
          border-color: rgba(255, 255, 255, 0.4);
        }

        &::placeholder {
          color: rgba(255, 255, 255, 0.3);
        }
      }

      button {
        padding: 12px 16px;
        border-radius: 6px;
        border: none;
        background: #3a7ca5;
        color: #fff;
        font-size: 16px;
        font-weight: 500;
        cursor: pointer;
        transition: background 0.15s;

        &:hover:not(:disabled) {
          background: #4a8cb5;
        }

        &:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
      }

      .error {
        color: #e63946;
        font-size: 14px;
        margin-top: 16px;
        margin-bottom: 0;
      }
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
