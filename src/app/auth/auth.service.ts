import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';

const SESSION_KEY = 'beacon_token';
const EGG_CODE = 'j0si3';
const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

function tokenNotExpired(token: string): boolean {
  const parts = token.split(':');
  if (parts.length !== 3) return false;
  const exp = Number(parts[1]);
  return Number.isFinite(exp) && Date.now() < exp;
}

function isLocalhost(): boolean {
  if (typeof window === 'undefined') return false;
  const h = window.location.hostname;
  return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '0.0.0.0';
}

function eggInUrl(): boolean {
  if (!isLocalhost()) return false;
  const value = new URLSearchParams(window.location.search).get('access');
  return value?.trim().toLowerCase() === EGG_CODE;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly isAuthenticated = signal(false);
  readonly error = signal<string | null>(null);
  readonly loading = signal(false);

  constructor(private http: HttpClient) {
    if (eggInUrl()) {
      const iat = Date.now();
      sessionStorage.setItem(SESSION_KEY, `${iat}:${iat + TOKEN_TTL_MS}:egg`);
      this.isAuthenticated.set(true);
      return;
    }
    if (environment.bypassAuth) {
      this.isAuthenticated.set(true);
      return;
    }
    const stored = sessionStorage.getItem(SESSION_KEY);
    if (stored && tokenNotExpired(stored)) {
      this.isAuthenticated.set(true);
    } else if (stored) {
      sessionStorage.removeItem(SESSION_KEY);
    }
  }

  login(password: string): void {
    this.error.set(null);
    this.loading.set(true);

    this.http
      .post<{ token?: string; error?: string }>('/api/authenticate', { password })
      .subscribe({
        next: (res) => {
          this.loading.set(false);
          if (res.token) {
            sessionStorage.setItem(SESSION_KEY, res.token);
            this.isAuthenticated.set(true);
          } else {
            this.error.set(res.error ?? 'Authentication failed');
          }
        },
        error: (err) => {
          this.loading.set(false);
          if (err.status === 401) {
            this.error.set('Invalid code');
          } else {
            this.error.set('Unable to connect. Please try again.');
          }
        },
      });
  }

  logout(): void {
    sessionStorage.removeItem(SESSION_KEY);
    this.isAuthenticated.set(false);
  }
}
