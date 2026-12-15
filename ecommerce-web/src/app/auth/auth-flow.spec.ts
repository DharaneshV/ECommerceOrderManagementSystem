import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, provideRouter, Router } from '@angular/router';
import { firstValueFrom, isObservable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { adminGuard } from './admin.guard';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';

describe('Angular authentication', () => {
  let http: HttpTestingController;
  let auth: AuthService;
  let router: Router;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });

    http = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    http.verify();
    sessionStorage.clear();
  });

  async function signIn(): Promise<void> {
    const login = firstValueFrom(auth.login('tester@example.com', 'TestOnly!42'));
    const request = http.expectOne({ method: 'POST', url: '/api/auth/login' });

    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({ accessToken: 'test-token' });
    await login;
  }

  async function checkAdminAccess() {
    const result = TestBed.runInInjectionContext(() =>
      adminGuard(new ActivatedRouteSnapshot(), router.routerState.snapshot),
    );

    return isObservable(result) ? firstValueFrom(result) : result;
  }

  it('redirects a signed-out user to login without calling the API', async () => {
    expect((await checkAdminAccess()).toString()).toBe('/login');
    http.expectNone('/api/auth/me');
  });

  it.each([
    { isAdmin: true, expected: true },
    { isAdmin: false, expected: '/catalog' },
  ])('checks access when the API returns isAdmin=$isAdmin', async ({ isAdmin, expected }) => {
    await signIn();

    const access = checkAdminAccess();
    const request = http.expectOne({ method: 'GET', url: '/api/auth/me' });

    expect(request.request.headers.get('Authorization')).toBe('Bearer test-token');
    request.flush({ userId: 'test-user', isAdmin });

    const result = await access;
    expect(typeof result === 'boolean' ? result : result.toString()).toBe(expected);
  });

  it('clears a rejected token and redirects to login on 401', async () => {
    await signIn();

    const access = checkAdminAccess();
    http.expectOne('/api/auth/me')
      .flush(null, { status: 401, statusText: 'Unauthorized' });

    expect((await access).toString()).toBe('/login');
    expect(auth.accessToken()).toBeNull();
  });

  it('omits the bearer token on requests outside the app API', async () => {
    await signIn();

    const url = 'https://example.com/data';
    const response = firstValueFrom(TestBed.inject(HttpClient).get(url));
    const request = http.expectOne(url);

    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({});
    await response;
  });
});
