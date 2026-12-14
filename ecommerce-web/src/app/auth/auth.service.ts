import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { tap } from 'rxjs';

interface LoginResponse {
  accessToken: string;
  isAdmin: boolean;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly session = signal<LoginResponse | null>(null);

  readonly accessToken = computed(() => this.session()?.accessToken ?? null);
  readonly isAdmin = computed(() => this.session()?.isAdmin === true);

  login(email: string, password: string) {
    return this.http
      .post<LoginResponse>('/api/auth/login', { email, password })
      .pipe(tap(response => this.session.set(response)));
  }

  register(email: string, password: string) {
    return this.http.post<{ id: string; email: string }>(
      '/api/auth/register',
      { email, password },
    );
  }

  logout(): void {
    this.session.set(null);
  }
}
