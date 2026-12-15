import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from './auth.service';

function getValidationMessages(error: unknown): string[] {
  if (typeof error !== 'object' || error === null || !('errors' in error)) {
    return [];
  }

  const fieldErrors = error.errors;
  if (typeof fieldErrors !== 'object' || fieldErrors === null) {
    return [];
  }

  return Object.values(fieldErrors).flatMap(messages =>
    Array.isArray(messages)
      ? messages.filter((message): message is string => typeof message === 'string')
      : [],
  );
}

@Component({
  selector: 'app-register-page',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <section class="auth-card" aria-labelledby="register-heading">
      <p class="auth-brand">Shopfront</p>
      <h1 id="register-heading">Create an account</h1>

      <form #form="ngForm" (ngSubmit)="register(form.valid === true)">
        <label for="register-name">Full name (optional)</label>
        <input id="register-name" name="fullName" type="text"
               autocomplete="name" [(ngModel)]="fullName" maxlength="100" />

        <label for="register-email">Email</label>
        <input id="register-email" name="email" type="email"
               autocomplete="username" [(ngModel)]="email" required email />

        <label for="register-password">Password</label>
        <input id="register-password" name="password" type="password"
               autocomplete="new-password" [(ngModel)]="password" required />

        <button type="submit" [disabled]="form.invalid || submitting()">
          {{ submitting() ? 'Creating account…' : 'Create account' }}
        </button>
      </form>

      @if (errors().length) {
        <ul role="alert">
          @for (error of errors(); track $index) {
            <li>{{ error }}</li>
          }
        </ul>
      }

      <p class="auth-footer">Already have an account? <a routerLink="/login">Sign in</a></p>
    </section>
  `,
})
export class RegisterPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly submitting = signal(false);
  readonly errors = signal<string[]>([]);

  fullName = '';
  email = '';
  password = '';

  register(valid: boolean): void {
    if (!valid || this.submitting()) return;

    this.submitting.set(true);
    this.errors.set([]);

    this.auth.register(this.email.trim(), this.password, this.fullName.trim() || undefined)
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: () => { void this.router.navigateByUrl('/login'); },
        error: (response: HttpErrorResponse) => {
          const messages = getValidationMessages(response.error);

          this.errors.set(messages.length
            ? messages
            : ['Could not create the account. Try again.']);
        },
      });
  }
}
