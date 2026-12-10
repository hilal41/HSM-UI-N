import { effect, inject, Injectable, signal } from '@angular/core';
import { AuthSessionService } from './auth-session.service';

export type NavLayoutMode = 'top' | 'sidebar';

const STORAGE_LAYOUT_PREFIX = 'hms.navLayout.';

@Injectable({ providedIn: 'root' })
export class NavLayoutPreferenceService {
  private readonly session = inject(AuthSessionService);
  private readonly layoutModeSignal = signal<NavLayoutMode>('top');

  readonly layoutMode = this.layoutModeSignal.asReadonly();
  readonly isSidebar = () => this.layoutModeSignal() === 'sidebar';
  readonly isTop = () => this.layoutModeSignal() === 'top';

  readonly layoutOptions: { label: string; value: NavLayoutMode; icon: string }[] = [
    { label: 'Top bar', value: 'top', icon: 'pi pi-bars' },
    { label: 'Side bar', value: 'sidebar', icon: 'pi pi-align-left' },
  ];

  constructor() {
    effect(() => {
      const user = this.session.user();
      if (!user?.id) {
        this.layoutModeSignal.set('top');
        return;
      }
      this.layoutModeSignal.set(this.readLayout(user.id));
    });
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

  private readLayout(userId: number): NavLayoutMode {
    try {
      const raw = localStorage.getItem(`${STORAGE_LAYOUT_PREFIX}${userId}`);
      return raw === 'sidebar' ? 'sidebar' : 'top';
    } catch {
      return 'top';
    }
  }
}
