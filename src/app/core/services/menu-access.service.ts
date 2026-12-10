import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { MenuItem } from 'primeng/api';
import { Observable, tap } from 'rxjs';
import { MeApiService } from '../api/me-api.service';
import type { AppMenuTree } from '../models/api-contracts';
import { AuthSessionService } from './auth-session.service';

/**
 * Child screens that app.routes.ts nests under a list route: `/new`, `/edit/:id`, `/session/:id`,
 * `/:id/menus` and a bare numeric `/:id`. Anything else needs its own menu — in particular a module
 * dashboard such as `/app/clinical` must not unlock sibling screens like `/app/clinical/medicines`.
 */
const CHILD_ROUTE_PATTERN = /^\/(new|edit\/\d+|session\/\d+|\d+\/menus|\d+)$/;

@Injectable({ providedIn: 'root' })
export class MenuAccessService {
  private readonly api = inject(MeApiService);
  private readonly router = inject(Router);
  private readonly session = inject(AuthSessionService);

  private readonly menusSignal = signal<AppMenuTree[]>([]);
  readonly menus = this.menusSignal.asReadonly();
  readonly menuItems = computed(() => this.toMenuItems(this.menusSignal()));
  readonly navMenuItems = computed(() =>
    this.toMenuItems(this.menusSignal().filter((m) => m.code !== 'account')),
  );
  readonly accountMenus = computed(() => {
    const account = this.menusSignal().find((m) => m.code === 'account');
    return account?.children ?? [];
  });
  readonly accountMenuItems = computed(() => this.toMenuItems(this.accountMenus()));

  loadMenus(): Observable<AppMenuTree[]> {
    return this.api.getMenus().pipe(tap((menus) => this.setMenus(menus)));
  }

  /** Applies a tree already present in a `/me` response, avoiding a second round-trip. */
  setMenus(menus: AppMenuTree[] | null | undefined): void {
    this.menusSignal.set(this.normalizeMenuTree(menus));
  }

  clear(): void {
    this.menusSignal.set([]);
  }

  /**
   * Where to send someone after sign-in, and what the nav then lights up. The shared dashboard when
   * they have it; otherwise the first module overview they do have — a medical store has no hospital
   * dashboard, so it opens on the pharmacy one rather than on Returns or Reports, whichever page
   * happened to sort first.
   */
  landingRoute(fallback: string): string {
    if (this.canAccessUrl(fallback)) return fallback;
    const pages = this.flatten(this.menusSignal()).filter((m) => !!m.route);
    const home = pages.find((m) => m.code.endsWith('.dashboard'));
    return home?.route ?? pages[0]?.route ?? fallback;
  }

  canAccessUrl(url: string): boolean {
    const cleanUrl = this.cleanUrl(url);
    // /app is only the shell's doorway; it redirects straight to a real page.
    if (cleanUrl === '/app') return true;

    const routes = new Set(this.flatten(this.menusSignal()).map((m) => this.cleanUrl(m.route ?? '')));

    // Before /me has answered, and for a business with nothing licensed yet, the shared dashboard is
    // the only page there is. Once a business has its own menus the dashboard has to be one of them:
    // a medical store is not licensed for the hospital overview, so it must not be sent there — it
    // would open a page that is on no menu, leaving the whole bar unlit.
    if (routes.size === 0) return cleanUrl === '/app/dashboard';

    // Legacy Branches URL redirects to Hospitals & Branches.
    if (cleanUrl === '/app/admin/branches') {
      return routes.has('/app/admin/hospitals') || routes.has('/app/admin/branches');
    }

    if (routes.has(cleanUrl)) return true;

    // Allow child editor/session routes only when their parent list menu is allowed.
    return [...routes].some((route) => this.isChildOfGrantedRoute(cleanUrl, route));
  }

  private isChildOfGrantedRoute(cleanUrl: string, route: string): boolean {
    if (route.length === 0 || !cleanUrl.startsWith(`${route}/`)) return false;
    return CHILD_ROUTE_PATTERN.test(cleanUrl.slice(route.length));
  }

  private toMenuItems(menus: AppMenuTree[]): MenuItem[] {
    // A module home such as /app/pharmacy is a prefix of its own sibling pages, so prefix matching
    // would keep it lit on every page of the module and the real page would share the highlight.
    // Those few match exactly; everything else keeps prefix matching, so an editor route such as
    // /app/pharmacy/stock/5 still marks Stock.
    const routes = this.flatten(menus)
      .map((m) => this.cleanUrl(m.route ?? ''))
      .filter((r) => r.length > 0);
    const moduleHomes = new Set(
      routes.filter((route) => routes.some((other) => other !== route && other.startsWith(`${route}/`))),
    );
    return menus
      .map((menu) => this.toMenuItem(menu, moduleHomes))
      .filter((item): item is MenuItem => item != null);
  }

  private toMenuItem(menu: AppMenuTree, moduleHomes: Set<string>): MenuItem | null {
    const childMenus = menu.children ?? [];
    const children = childMenus
      .map((child) => this.toMenuItem(child, moduleHomes))
      .filter((item): item is MenuItem => item != null);

    if (!menu.route && children.length === 0) return null;

    const route = menu.route ?? undefined;

    const item: MenuItem = {
      label: menu.label,
      icon: menu.icon ?? undefined,
      routerLink: route,
      routerLinkActiveOptions: route && moduleHomes.has(this.cleanUrl(route)) ? { exact: true } : undefined,
      command: route
        ? () => {
            void this.router.navigateByUrl(route);
          }
        : undefined,
    };

    if (children.length > 0) {
      item.items = children;
    }

    return item;
  }

  private normalizeMenuTree(menus: AppMenuTree[] | null | undefined): AppMenuTree[] {
    if (!Array.isArray(menus)) {
      return [];
    }
    return menus.map((menu) => ({
      ...menu,
      children: this.normalizeMenuTree(menu.children),
    }));
  }

  private flatten(menus: AppMenuTree[]): AppMenuTree[] {
    return menus.flatMap((menu) => [menu, ...this.flatten(menu.children ?? [])]);
  }

  private cleanUrl(url: string): string {
    const base = url.split('?')[0].split('#')[0];
    return base.endsWith('/') && base.length > 1 ? base.slice(0, -1) : base;
  }
}
