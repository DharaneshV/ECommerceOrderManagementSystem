import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { afterEach, expect, it, vi } from 'vitest';
import { RegisterPage } from './register-page';

async function configureRegisterPage() {
  await TestBed.configureTestingModule({
    imports: [RegisterPage],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
    ],
  }).compileComponents();

  return {
    fixture: TestBed.createComponent(RegisterPage),
    http: TestBed.inject(HttpTestingController),
    router: TestBed.inject(Router),
  };
}

afterEach(() => {
  TestBed.inject(HttpTestingController).verify();
});

it('creates an account and navigates to login on success', async () => {
  const { fixture, http, router } = await configureRegisterPage();
  const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
  const page = fixture.componentInstance;
  page.email = ' new@example.com ';
  page.password = 'Valid-test-password1!';

  page.register(true);
  const request = http.expectOne('/api/auth/register');
  expect(request.request.method).toBe('POST');
  expect(request.request.body).toEqual({
    email: 'new@example.com',
    password: 'Valid-test-password1!',
  });

  request.flush(
    { id: 'user-id', email: 'new@example.com' },
    { status: 201, statusText: 'Created' },
  );

  expect(navigate).toHaveBeenCalledWith('/login');
  expect(page.submitting()).toBe(false);
});

it('shows validation messages returned by Identity', async () => {
  const { fixture, http } = await configureRegisterPage();
  const page = fixture.componentInstance;
  page.email = 'existing@example.com';
  page.password = 'weak';

  page.register(true);
  http.expectOne('/api/auth/register').flush(
    {
      errors: {
        DuplicateUserName: ['The email is already taken.'],
        PasswordTooShort: ['Passwords must be at least 6 characters.'],
      },
    },
    { status: 400, statusText: 'Bad Request' },
  );
  fixture.detectChanges();

  expect(page.errors()).toEqual([
    'The email is already taken.',
    'Passwords must be at least 6 characters.',
  ]);
  expect((fixture.nativeElement as HTMLElement).textContent)
    .toContain('The email is already taken.');
});

it('does not send an invalid form', async () => {
  const { fixture, http } = await configureRegisterPage();

  fixture.componentInstance.register(false);

  http.expectNone('/api/auth/register');
});
