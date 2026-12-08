import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { tap } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly token = signal<string | null>(null);

  readonly accessToken = this.token.asReadonly();

  login(email: string, password: string) {
    return this.http
      .post<{ accessToken: string }>('/api/auth/login', { email, password })
      .pipe(tap(response => this.token.set(response.accessToken)));
  }

  register(email: string, password: string) {
    return this.http.post<{ id: string; email: string }>(
      '/api/auth/register',
      { email, password },
    );
  }

  logout(): void {
    this.token.set(null);
  }
}