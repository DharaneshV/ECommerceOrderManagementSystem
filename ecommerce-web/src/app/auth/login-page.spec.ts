import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service';
import { LoginPage } from './login-page';

describe('LoginPage', () => {
  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
    sessionStorage.clear();
  });

  it.each([
    { isAdmin: false, destination: '/catalog' },
    { isAdmin: true, destination: '/admin/dashboard' },
  ])('routes a signed-in user to $destination', ({ isAdmin, destination }) => {
    TestBed.configureTestingModule({
      imports: [LoginPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });

    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const page = TestBed.createComponent(LoginPage).componentInstance;
    const auth = TestBed.inject(AuthService);

    page.email = 'demo@example.com';
    page.password = 'TestOnly!42';
    page.login(true);

    TestBed.inject(HttpTestingController)
      .expectOne({ method: 'POST', url: '/api/auth/login' })
      .flush({ accessToken: 'test-token', isAdmin });

    expect(auth.accessToken()).toBe('test-token');
    expect(auth.isAdmin()).toBe(isAdmin);
    expect(navigate).toHaveBeenCalledWith(destination);
  });
});
