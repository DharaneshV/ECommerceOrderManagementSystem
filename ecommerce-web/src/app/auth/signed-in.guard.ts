import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

export const signedInGuard: CanActivateFn = () =>
  Boolean(inject(AuthService).accessToken()) ||
  inject(Router).createUrlTree(['/login']);
