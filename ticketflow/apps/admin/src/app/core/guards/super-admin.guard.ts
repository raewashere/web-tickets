import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService, reportError } from '@ticketflow/data-access';

export const superAdminGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  try {
    const authState = await auth.waitForAuthReady();

    if (!authState.user) {
      return router.createUrlTree(['/login']);
    }

    if (authState.roles.length === 0) {
      await auth.refreshRoles();
    }

    if (auth.isAdmin()) {
      return true;
    }
  } catch (err) {
    reportError(err, { operation: 'admin.superAdminGuard' });
    return router.createUrlTree(['/login']);
  }

  // Not an admin: redirect back to main artist dashboard
  return router.createUrlTree(['/dashboard']);
};
