import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthSessionService } from '../services/auth-session.service';
import { MenuAccessService } from '../services/menu-access.service';

export const guestGuard: CanActivateFn = () => {
  const session = inject(AuthSessionService);
  const menuAccess = inject(MenuAccessService);
  const router = inject(Router);
  if (session.isAuthenticated()) {
    return router.createUrlTree([menuAccess.landingRoute(session.defaultAppRoute())]);
  }
  return true;
};
