import { effect, inject, Injectable, signal } from '@angular/core';
import { AuthSessionService } from './auth-session.service';

export type NavLayoutMode = 'top' | 'sidebar';

const STORAGE_LAYOUT_PREFIX = 'hms.navLayout.';

/** Maps the API's tenant setting (Sidebar / Top) onto the shell's own vocabulary. */
export function navLayoutFromTenant(value: string | null | undefined): NavLayoutMode {
  return (value ?? '').toLowerCase() === 'top' ? 'top' : 'sidebar';
}

@Injectable({ providedIn: 'root' })
export class NavLayoutPreferenceService {
  private readonly session = inject(AuthSessionService);
  private readonly layoutModeSignal = signal<NavLayoutMode>('sidebar');

  /**
   * What the tenant was set up with, chosen by the Developer when the business was created:
   * a hospital keeps the grouped side menu, a single-counter business like a medical store gets
   * the flat top bar. A user's own choice, when they make one, wins over it.
   */
  private readonly tenantLayoutSignal = signal<NavLayoutMode>('sidebar');

  readonly layoutMode = this.layoutModeSignal.asReadonly();
  readonly tenantLayout = this.tenantLayoutSignal.asReadonly();
  readonly isSidebar = () => this.layoutModeSignal() === 'sidebar';
  readonly isTop = () => this.layoutModeSignal() === 'top';

  /**
   * True when the top bar should list the pages themselves rather than group dropdowns — the
   * counter layout. Only when the tenant is set up that way and the user has not switched.
   */
  readonly isFlatTopNav = () => this.tenantLayoutSignal() === 'top' && this.layoutModeSignal() === 'top';

  readonly layoutOptions: { label: string; value: NavLayoutMode; icon: string }[] = [
    { label: 'Top bar', value: 'top', icon: 'pi pi-bars' },
    { label: 'Side bar', value: 'sidebar', icon: 'pi pi-align-left' },
  ];

  constructor() {
    effect(() => {
      const user = this.session.user();
      if (!user?.id) {
        this.layoutModeSignal.set(this.tenantLayoutSignal());
        return;
      }
      this.layoutModeSignal.set(this.readLayout(user.id) ?? this.tenantLayoutSignal());
    });
  }

  /** Applied from `/me` on every session load. */
  setTenantLayout(value: string | null | undefined): void {
    const mode = navLayoutFromTenant(value);
    this.tenantLayoutSignal.set(mode);
    const userId = this.session.user()?.id;
    // Only the tenant default moves; a user who picked a layout keeps it.
    if (userId == null || this.readLayout(userId) == null) {
      this.layoutModeSignal.set(mode);
    }
  }

  setLayoutMode(mode: NavLayoutMode): void {
    if (mode !== 'top' && mode !== 'sidebar') return;
    this.layoutModeSignal.set(mode);
    const userId = this.session.user()?.id;
    if (userId == null) return;
    try {
      localStorage.setItem(`${STORAGE_LAYOUT_PREFIX}${userId}`, mode);
    } catch {
      // Ignore quota / private-mode failures; in-memory mode still applies.
    }
  }

  /** The user's own stored choice, or null when they have never picked one. */
  private readLayout(userId: number): NavLayoutMode | null {
    try {
      const raw = localStorage.getItem(`${STORAGE_LAYOUT_PREFIX}${userId}`);
      if (raw === 'sidebar' || raw === 'top') return raw;
      return null;
    } catch {
      return null;
    }
  }
}
