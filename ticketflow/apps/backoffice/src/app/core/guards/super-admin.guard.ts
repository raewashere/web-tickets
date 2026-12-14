import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService, reportError, reportWarn } from '@ticketflow/data-access';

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

    reportWarn('Non-admin user denied access to backoffice', {
      operation: 'backoffice.superAdminGuard',
      userId: authState.user.id,
    });
    await auth.logout();
  } catch (err) {
    reportError(err, { operation: 'backoffice.superAdminGuard' });
  }

  return router.createUrlTree(['/login'], { queryParams: { reason: 'forbidden' } });
};
