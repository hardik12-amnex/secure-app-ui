import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { AuthService } from '../services/auth.service';

/**
 * Route guard for protected routes.
 * Checks the in-memory isLoggedIn flag. Since the JWT is in an HttpOnly cookie,
 * there is no persistent auth state to restore on page refresh — users must
 * re-login after a page refresh. This is correct behaviour for stateless apps.
 */
export const authGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (authService.isLoggedIn) {
    return true;
  }

  router.navigate(['/login']);
  return false;
};
