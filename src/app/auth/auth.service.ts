import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';

const SESSION_KEY = 'beacon_token';

function tokenNotExpired(token: string): boolean {
  const parts = token.split(':');
  if (parts.length !== 3) return false;
  const exp = Number(parts[1]);
  return Number.isFinite(exp) && Date.now() < exp;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly isAuthenticated = signal(false);
  readonly error = signal<string | null>(null);
  readonly loading = signal(false);

  constructor(private http: HttpClient) {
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
