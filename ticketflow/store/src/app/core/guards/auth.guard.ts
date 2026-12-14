import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService, reportError } from '@ticketflow/data-access';

export const authGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  try {
    await auth.waitForAuthReady();
    if (auth.isAuthenticated()) {
      return true;
    }
  } catch (err) {
    reportError(err, { operation: 'store.authGuard' });
  }

  return router.parseUrl('/login');
};
