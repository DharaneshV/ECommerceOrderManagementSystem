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
    <h1>Sign in</h1>

    <form #form="ngForm" (ngSubmit)="login(form.valid === true)">
      <label for="email">Email</label>
      <input id="email" name="email" type="email" autocomplete="username"
             [(ngModel)]="email" required email />

      <label for="password">Password</label>
      <input id="password" name="password" type="password"
             autocomplete="current-password" [(ngModel)]="password" required />

      <button type="submit" [disabled]="form.invalid || submitting()">
        {{ submitting() ? 'Signing in…' : 'Sign in' }}
      </button>
    </form>

    @if (error()) {
      <p role="alert">{{ error() }}</p>
    }
    <p class="auth-alternative">New here? <a routerLink="/register">Create an account</a></p>
  `,
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly submitting = signal(false);
  readonly error = signal('');

  email = '';
  password = '';

  login(valid: boolean): void {
    if (!valid || !this.email.trim() || this.submitting()) return;

    this.submitting.set(true);
    this.error.set('');

    this.auth.login(this.email.trim(), this.password)
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: ({ isAdmin }) => {
          void this.router.navigateByUrl(isAdmin ? '/admin/dashboard' : '/catalog');
        },
        error: (response: HttpErrorResponse) => {
          this.error.set(response.status === 401
            ? 'Invalid email or password.'
            : 'Could not sign in. Try again.');
        },
      });
  }
}