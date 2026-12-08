import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { AuthService } from './auth.service';

export const adminGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const http = inject(HttpClient);
  const loginUrl = router.createUrlTree(['/login']);
  const catalogUrl = router.createUrlTree(['/catalog']);

  if (!auth.accessToken()) {
    return loginUrl;
  }

  return http.get<{ isAdmin: boolean }>('/api/auth/me').pipe(
    map(profile => profile.isAdmin ? true : catalogUrl),
    catchError((error: HttpErrorResponse) => {
      if (error.status === 401) {
        auth.logout();
        return of(loginUrl);
      }

      return of(catalogUrl);
    }),
  );
};
