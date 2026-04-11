import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';

const SESSION_KEY = 'beacon_auth';

@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly isAuthenticated = signal(false);
  readonly error = signal<string | null>(null);
  readonly loading = signal(false);

  constructor(private http: HttpClient) {
    if (environment.bypassAuth || sessionStorage.getItem(SESSION_KEY) === 'true') {
      this.isAuthenticated.set(true);
    }
  }

  login(password: string): void {
    this.error.set(null);
    this.loading.set(true);

    this.http
      .post<{ authenticated?: boolean; error?: string }>('/api/authenticate', { password })
      .subscribe({
        next: (res) => {
          this.loading.set(false);
          if (res.authenticated) {
            sessionStorage.setItem(SESSION_KEY, 'true');
            this.isAuthenticated.set(true);
          } else {
            this.error.set(res.error ?? 'Authentication failed');
          }
        },
        error: (err) => {
          this.loading.set(false);
          if (err.status === 401) {
            this.error.set('Invalid password');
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
