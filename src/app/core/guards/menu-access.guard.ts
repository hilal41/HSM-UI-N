import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { CanActivateChildFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { AuthSessionService } from '../services/auth-session.service';
import { MenuAccessService } from '../services/menu-access.service';
import { SessionBootstrapService } from '../services/session-bootstrap.service';

export const menuAccessGuard: CanActivateChildFn = (_route, state) => {
  const menus = inject(MenuAccessService);
  const router = inject(Router);
  const session = inject(AuthSessionService);
  const bootstrap = inject(SessionBootstrapService);

  // Somewhere this user can actually be: the shared dashboard when they have it, their own first
  // page when they do not. Falling back to a page they are not licensed for only bounces them.
  const fallback = () => router.createUrlTree([menus.landingRoute(session.defaultAppRoute())]);
  const decide = () => (menus.canAccessUrl(state.url) ? true : fallback());

  if (menus.menus().length > 0) {
    return decide();
  }

  return bootstrap.ensureLoaded().pipe(
    map(() => decide()),
    catchError((err: unknown) => {
      // A 401 is already handled by the interceptor (refresh, or sign-out once the refresh token
      // is rejected). Any other failure — API unreachable (status 0), 5xx — used to bounce between
      // guestGuard (authenticated → dashboard) and this guard (/me failed → /login) forever,
      // re-requesting /me on every hop. Clearing the session lets guestGuard keep the user on /login.
      if (!(err instanceof HttpErrorResponse) || err.status !== 401) {
        bootstrap.clear();
        session.clearSession();
      }
      return of(router.createUrlTree(['/login']));
    }),
  );
};
