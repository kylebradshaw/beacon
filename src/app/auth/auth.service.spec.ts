import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { AuthService } from './auth.service';
import { environment } from '../../environments/environment';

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

  it('should set error to fallback when no token and no error in response', () => {
    service.isAuthenticated.set(false);
    service.login('test');

    const req = httpMock.expectOne('/api/authenticate');
    req.flush({});

    expect(service.isAuthenticated()).toBe(false);
    expect(service.error()).toBe('Authentication failed');
  });
});

describe('AuthService constructor (bypassAuth=false)', () => {
  let httpMock: HttpTestingController;
  let originalBypass: boolean;

  beforeEach(() => {
    sessionStorage.clear();
    originalBypass = environment.bypassAuth;
    environment.bypassAuth = false;
  });

  afterEach(() => {
    environment.bypassAuth = originalBypass;
    sessionStorage.clear();
    httpMock?.verify();
  });

  function freshService(): AuthService {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), AuthService],
    });
    const svc = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
    return svc;
  }

  it('authenticates from a valid stored token', () => {
    const valid = `${Date.now()}:${Date.now() + 86400000}:sig`;
    sessionStorage.setItem('beacon_token', valid);
    const svc = freshService();
    expect(svc.isAuthenticated()).toBe(true);
  });

  it('discards an expired stored token', () => {
    const expired = `${Date.now() - 86400000}:${Date.now() - 1000}:sig`;
    sessionStorage.setItem('beacon_token', expired);
    const svc = freshService();
    expect(svc.isAuthenticated()).toBe(false);
    expect(sessionStorage.getItem('beacon_token')).toBeNull();
  });

  it('discards a malformed token (wrong number of parts)', () => {
    sessionStorage.setItem('beacon_token', 'bad-token');
    const svc = freshService();
    expect(svc.isAuthenticated()).toBe(false);
  });

  it('discards a token with non-numeric expiry', () => {
    sessionStorage.setItem('beacon_token', `${Date.now()}:not-a-number:sig`);
    const svc = freshService();
    expect(svc.isAuthenticated()).toBe(false);
  });

  it('auto-submits when ?access= query param is present', () => {
    const originalLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...originalLocation, search: '?access=ABCD1234' },
    });

    const svc = freshService();
    const req = httpMock.expectOne('/api/authenticate');
    expect(req.request.body).toEqual({ password: 'ABCD1234' });
    req.flush({ token: `${Date.now()}:${Date.now() + 86400000}:sig` });
    expect(svc.isAuthenticated()).toBe(true);

    Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
  });

  it('ignores blank ?access= values', () => {
    const originalLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...originalLocation, search: '?access=' },
    });

    const svc = freshService();
    httpMock.expectNone('/api/authenticate');
    expect(svc.isAuthenticated()).toBe(false);

    Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
  });
});
