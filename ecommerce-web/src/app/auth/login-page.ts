import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from './auth.service';

@Component({
  selector: 'app-login-page',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <section class="auth-card" aria-labelledby="sign-in-heading">
      <p class="auth-brand">Shopfront</p>
      <h1 id="sign-in-heading">Sign in</h1>

      @if (error()) {
        <p role="alert">{{ error() }}</p>
      }

      <form #form="ngForm" (ngSubmit)="login(form.valid === true)">
        <label for="email">Email</label>
        <input id="email" name="email" type="email" autocomplete="username"
               [(ngModel)]="email" required email maxlength="256" />

        <label for="password">Password</label>
        <div class="password-field">
          <input id="password" name="password"
                 [type]="showPassword() ? 'text' : 'password'"
                 autocomplete="current-password" [(ngModel)]="password" required />
          <button type="button" class="button-secondary" aria-controls="password"
                  (click)="togglePassword()">
            {{ showPassword() ? 'Hide' : 'Show' }}
          </button>
        </div>

        <button type="submit" [disabled]="form.invalid || submitting()">
          {{ submitting() ? 'Signing in…' : 'Sign in' }}
        </button>
      </form>

      <p class="auth-footer">
        New to Shopfront? <a routerLink="/register">Create an account</a>
      </p>
    </section>
  `,
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly submitting = signal(false);
  readonly error = signal('');
  readonly showPassword = signal(false);

  email = '';
  password = '';

  togglePassword(): void {
    this.showPassword.update(visible => !visible);
  }

  login(valid: boolean): void {
    if (!valid || this.submitting()) return;

    this.submitting.set(true);
    this.error.set('');

    this.auth.login(this.email.trim(), this.password)
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: response => {
          void this.router.navigateByUrl(
            response.isAdmin ? '/admin/dashboard' : '/catalog',
          );
        },
        error: (response: HttpErrorResponse) => {
          this.error.set(response.status === 401
            ? 'Invalid email or password.'
            : 'Could not sign in. Try again.');
        },
      });
  }
}
