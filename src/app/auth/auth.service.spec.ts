import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), AuthService],
    });
    service = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    sessionStorage.clear();
  });

  it('should start as authenticated when bypassAuth is true (dev mode)', () => {
    expect(service.isAuthenticated()).toBe(true);
  });

  it('should start as authenticated when session exists', () => {
    sessionStorage.setItem('beacon_auth', 'true');
    const freshService = TestBed.inject(AuthService);
    expect(freshService.isAuthenticated()).toBe(true);
  });

  it('should set authenticated on successful login', () => {
    service.isAuthenticated.set(false);
    service.login('correct');

    const req = httpMock.expectOne('/api/authenticate');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ password: 'correct' });
    req.flush({ authenticated: true });

    expect(service.isAuthenticated()).toBe(true);
    expect(service.error()).toBeNull();
    expect(sessionStorage.getItem('beacon_auth')).toBe('true');
  });

  it('should set error on 401 response', () => {
    service.isAuthenticated.set(false);
    service.login('wrong');

    const req = httpMock.expectOne('/api/authenticate');
    req.flush({ error: 'Invalid password' }, { status: 401, statusText: 'Unauthorized' });

    expect(service.isAuthenticated()).toBe(false);
    expect(service.error()).toBe('Invalid password');
  });

  it('should set error on server error', () => {
    service.isAuthenticated.set(false);
    service.login('test');

    const req = httpMock.expectOne('/api/authenticate');
    req.flush(null, { status: 500, statusText: 'Internal Server Error' });

    expect(service.isAuthenticated()).toBe(false);
    expect(service.error()).toBe('Unable to connect. Please try again.');
  });

  it('should track loading state during login', () => {
    service.isAuthenticated.set(false);
    expect(service.loading()).toBe(false);

    service.login('test');
    expect(service.loading()).toBe(true);

    const req = httpMock.expectOne('/api/authenticate');
    req.flush({ authenticated: true });
    expect(service.loading()).toBe(false);
  });

  it('should clear session on logout', () => {
    service.isAuthenticated.set(true);
    sessionStorage.setItem('beacon_auth', 'true');

    service.logout();

    expect(service.isAuthenticated()).toBe(false);
    expect(sessionStorage.getItem('beacon_auth')).toBeNull();
  });
});
