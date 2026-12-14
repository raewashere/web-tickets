// apps/admin/src/app/core/guards/doorman.guard.ts
// Allows admins, artists, AND doormen to access the access-control scanner.
// When navigating to `/events/:id/access-control`, enforces that non-admins
// (especially doormen) are explicitly authorized for that specific event.

import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService, reportError, reportWarn } from '@ticketflow/data-access';
import { AccessControlService } from '../../features/access-control/access-control.service';

export const doormanGuard: CanActivateFn = async (route) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const accessControl = inject(AccessControlService);

  try {
    const authState = await auth.waitForAuthReady();

    if (!authState.user) {
      return router.createUrlTree(['/login']);
    }

    let roles = auth.roles();
    if (roles.length === 0) {
      roles = await auth.refreshRoles();
    }
    const isAllowed = roles.some((r) => ['admin', 'artist', 'doorman'].includes(r));

    if (!isAllowed) {
      return router.createUrlTree(['/login']);
    }

    const eventId = route.paramMap.get('id');
    if (eventId && !roles.includes('admin')) {
      const canAccess = await accessControl.canAccessEvent(eventId);
      if (!canAccess) {
        reportWarn('Blocked access-control navigation to uninvited/unauthorized event', {
          operation: 'admin.doormanGuard',
          userId: authState.user.id,
          eventId,
        });
        return router.createUrlTree(['/access-control'], {
          queryParams: { unauthorizedEvent: '1' },
        });
      }
    }

    return true;
  } catch (err) {
    reportError(err, { operation: 'admin.doormanGuard' });
    return router.createUrlTree(['/login']);
  }
};
