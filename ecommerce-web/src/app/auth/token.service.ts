import { Injectable } from '@angular/core';

export interface StoredSession {
  accessToken: string;
  isAdmin: boolean;
  fullName?: string | null;
}

const SESSION_KEY = 'ecommerce_session';

@Injectable({ providedIn: 'root' })
export class TokenService {
  private memorySession: StoredSession | null = null;

  getSession(): StoredSession | null {
    if (this.memorySession) {
      return this.memorySession;
    }

    try {
      const raw = globalThis.sessionStorage?.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<StoredSession>;
      if (typeof parsed.accessToken !== 'string' || !parsed.accessToken) {
        return null;
      }

      this.memorySession = {
        accessToken: parsed.accessToken,
        isAdmin: parsed.isAdmin === true,
        fullName: typeof parsed.fullName === 'string' ? parsed.fullName : null,
      };
      return this.memorySession;
    } catch {
      return null;
    }
  }

  getToken(): string | null {
    return this.getSession()?.accessToken ?? null;
  }

  setSession(session: StoredSession): void {
    this.memorySession = session;
    try {
      globalThis.sessionStorage?.setItem(SESSION_KEY, JSON.stringify(session));
    } catch {
      // Ignore storage errors in restricted environments.
    }
  }

  clear(): void {
    this.memorySession = null;
    try {
      globalThis.sessionStorage?.removeItem(SESSION_KEY);
    } catch {
      // Ignore storage errors in restricted environments.
    }
  }
}
