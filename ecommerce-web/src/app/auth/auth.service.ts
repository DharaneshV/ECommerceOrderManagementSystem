import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { tap } from 'rxjs';
import { TokenService, type StoredSession } from './token.service';

interface LoginResponse {
  accessToken: string;
  isAdmin: boolean;
  fullName?: string | null;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly tokens = inject(TokenService);
  private readonly session = signal<StoredSession | null>(this.tokens.getSession());

  readonly accessToken = computed(() => this.session()?.accessToken ?? null);
  readonly isAdmin = computed(() => this.session()?.isAdmin === true);
  readonly fullName = computed(() => this.session()?.fullName ?? null);

  login(email: string, password: string) {
    return this.http
      .post<LoginResponse>('/api/auth/login', { email, password })
      .pipe(
        tap(response => {
          const next: StoredSession = {
            accessToken: response.accessToken,
            isAdmin: response.isAdmin === true,
            fullName: response.fullName ?? null,
          };
          this.tokens.setSession(next);
          this.session.set(next);
        }),
      );
  }

  register(email: string, password: string, fullName?: string) {
    const body = fullName?.trim()
      ? { email, password, fullName: fullName.trim() }
      : { email, password };

    return this.http.post<{ id: string; email: string; fullName?: string | null }>(
      '/api/auth/register',
      body,
    );
  }

  logout(): void {
    this.tokens.clear();
    this.session.set(null);
  }
}
