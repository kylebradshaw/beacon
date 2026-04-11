import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { AuthService } from './auth.service';

const FAKE_TOKEN = `${Date.now()}:${Date.now() + 86400000}:fakesig`;
const EXPIRED_TOKEN = `${Date.now() - 86400000}:${Date.now() - 1000}:fakesig`;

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

  it('should start as authenticated when a valid token exists in session', () => {
    sessionStorage.setItem('beacon_token', FAKE_TOKEN);
    const freshService = TestBed.inject(AuthService);
    expect(freshService.isAuthenticated()).toBe(true);
  });

  it('should set authenticated on successful login with token', () => {
    service.isAuthenticated.set(false);
    service.login('BEACON-1234-5678');

    const req = httpMock.expectOne('/api/authenticate');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ password: 'BEACON-1234-5678' });
    req.flush({ token: FAKE_TOKEN });

    expect(service.isAuthenticated()).toBe(true);
    expect(service.error()).toBeNull();
    expect(sessionStorage.getItem('beacon_token')).toBe(FAKE_TOKEN);
  });

  it('should set error on 401 response', () => {
    service.isAuthenticated.set(false);
    service.login('wrong');

    const req = httpMock.expectOne('/api/authenticate');
    req.flush({ error: 'Invalid code' }, { status: 401, statusText: 'Unauthorized' });

    expect(service.isAuthenticated()).toBe(false);
    expect(service.error()).toBe('Invalid code');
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
    req.flush({ token: FAKE_TOKEN });
    expect(service.loading()).toBe(false);
  });

  it('should clear session on logout', () => {
    service.isAuthenticated.set(true);
    sessionStorage.setItem('beacon_token', FAKE_TOKEN);

    service.logout();

    expect(service.isAuthenticated()).toBe(false);
    expect(sessionStorage.getItem('beacon_token')).toBeNull();
  });
});
