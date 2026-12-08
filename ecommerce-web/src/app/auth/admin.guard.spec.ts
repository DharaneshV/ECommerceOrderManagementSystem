import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  GuardResult,
  Router,
  RouterStateSnapshot,
  provideRouter,
} from '@angular/router';
import { firstValueFrom, isObservable } from 'rxjs';
import { afterEach, expect, it } from 'vitest';
import { AuthService } from './auth.service';
import { adminGuard } from './admin.guard';

function configureGuardTest() {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
    ],
  });

  return {
    auth: TestBed.inject(AuthService),
    http: TestBed.inject(HttpTestingController),
    router: TestBed.inject(Router),
  };
}

async function runGuard(): Promise<GuardResult> {
  const result = TestBed.runInInjectionContext(() =>
    adminGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
  );

  return isObservable(result) ? await firstValueFrom(result) : result;
}

async function signIn(
  auth: AuthService,
  http: HttpTestingController,
): Promise<void> {
  auth.login('user@example.com', 'test-password').subscribe();
  http.expectOne('/api/auth/login').flush({ accessToken: 'test-token' });
}

afterEach(() => {
  TestBed.inject(HttpTestingController).verify();
});

it('redirects signed-out users to login without requesting their profile', async () => {
  const { http, router } = configureGuardTest();

  const result = await runGuard();

  expect(router.serializeUrl(result as ReturnType<Router['createUrlTree']>))
    .toBe('/login');
  http.expectNone('/api/auth/me');
});

it('allows admins through', async () => {
  const { auth, http } = configureGuardTest();
  await signIn(auth, http);

  const decision = runGuard();
  http.expectOne('/api/auth/me').flush({ isAdmin: true });

  expect(await decision).toBe(true);
});

it('redirects customers to the catalog', async () => {
  const { auth, http, router } = configureGuardTest();
  await signIn(auth, http);

  const decision = runGuard();
  http.expectOne('/api/auth/me').flush({ isAdmin: false });

  const result = await decision;
  expect(router.serializeUrl(result as ReturnType<Router['createUrlTree']>))
    .toBe('/catalog');
});

it('clears a rejected token and redirects to login on 401', async () => {
  const { auth, http, router } = configureGuardTest();
  await signIn(auth, http);

  const decision = runGuard();
  http.expectOne('/api/auth/me').flush(
    { message: 'Unauthorized' },
    { status: 401, statusText: 'Unauthorized' },
  );

  const result = await decision;
  expect(auth.accessToken()).toBeNull();
  expect(router.serializeUrl(result as ReturnType<Router['createUrlTree']>))
    .toBe('/login');
});
