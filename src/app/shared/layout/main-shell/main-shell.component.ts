import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  HostListener,
  inject,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, take } from 'rxjs';
import { MeApiService } from '../../../core/api/me-api.service';
import { Confirmation, MenuItem, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MenubarModule } from 'primeng/menubar';
import { PanelMenuModule } from 'primeng/panelmenu';
import { ToastModule } from 'primeng/toast';
import { SessionBootstrapService } from '../../../core/services/session-bootstrap.service';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { MenuPermissionService } from '../../../core/services/menu-permission.service';
import { MenuAccessService } from '../../../core/services/menu-access.service';
import { NavLayoutPreferenceService } from '../../../core/services/nav-layout-preference.service';
import { APP_LOGO_URL, APP_PRODUCT_NAME, APP_PRODUCT_TAGLINE } from '../../../core/brand/app-brand';
import { AccountMenuComponent } from '../../components/account-menu/account-menu.component';
import { BranchSwitcherComponent } from '../../components/branch-switcher/branch-switcher.component';

/** Patients list — target of the top-bar search pill / Ctrl+K. */
const PATIENT_SEARCH_ROUTE = '/app/clinical/patients';
const DANGER_CONFIRM_PATTERN = /\b(delete|remove|void|deactivate|discard|cancel line|revoke)\b/i;

@Component({
  selector: 'app-main-shell',
  imports: [
    RouterOutlet,
    RouterLink,
    MenubarModule,
    PanelMenuModule,
    ToastModule,
    ConfirmDialogModule,
    AccountMenuComponent,
    BranchSwitcherComponent,
    ButtonModule,
  ],
  templateUrl: './main-shell.component.html',
  styleUrl: './main-shell.component.scss',
  host: {
    '[class.hms-platform-shell]': 'isPlatformUser()',
  },
})
export class MainShellComponent implements OnInit {
  private readonly session = inject(AuthSessionService);
  private readonly menuAccess = inject(MenuAccessService);
  private readonly menuPermissions = inject(MenuPermissionService);
  private readonly bootstrap = inject(SessionBootstrapService);
  private readonly meApi = inject(MeApiService);
  private readonly messages = inject(MessageService);
  private readonly navLayout = inject(NavLayoutPreferenceService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly navHost = viewChild<ElementRef<HTMLElement>>('navHost');
  private navViewport: HTMLElement | null = null;
  private navTrack: HTMLElement | null = null;
  private navOffsetPx = 0;
  private resizeObserver: ResizeObserver | null = null;

  readonly canScrollLeft = signal(false);
  readonly canScrollRight = signal(false);

  readonly menuModel = this.menuAccess.navMenuItems;
  private readonly currentUrl = signal(this.router.url);

  /** Index of the top-level module that owns the current route (longest routerLink prefix wins). */
  private readonly activeRootIndex = computed(() => {
    const url = this.currentUrl().split(/[?#]/)[0];
    let best = -1;
    let bestLen = -1;
    this.menuModel().forEach((item, index) => {
      for (const route of this.collectRoutes(item)) {
        const matches = url === route || url.startsWith(route.endsWith('/') ? route : `${route}/`);
        if (matches && route.length > bestLen) {
          best = index;
          bestLen = route.length;
        }
      }
    });
    return best;
  });

  /**
   * Top-bar model. A business set up with the counter layout gets every page listed flat — no
   * group dropdowns — which is how a shop expects to reach Dispense, Stock or Returns in one tap.
   * Everyone else keeps the grouped modules.
   */
  readonly navModel = computed<MenuItem[]>(() => {
    const items = this.navLayout.isFlatTopNav() ? this.flatten(this.menuModel()) : this.menuModel();
    const url = this.currentUrl().split(/[?#]/)[0];
    const active = this.navLayout.isFlatTopNav() ? this.activeFlatIndex(items, url) : this.activeRootIndex();
    return items.map((item, index) =>
      index === active
        ? { ...item, styleClass: [item.styleClass, 'app-shell-nav-item--active'].filter(Boolean).join(' ') }
        : item,
    );
  });

  /**
   * Sidebar model. The section holding the current page is opened and marked, so a user who has
   * just signed in can see where they are instead of facing a wall of closed groups.
   */
  readonly sideNavModel = computed<MenuItem[]>(() => {
    const active = this.activeRootIndex();
    return this.menuModel().map((item, index) =>
      index === active
        ? {
            ...item,
            expanded: true,
            styleClass: [item.styleClass, 'app-shell-nav-item--active'].filter(Boolean).join(' '),
          }
        : item,
    );
  });

  /** Leaf pages only, in menu order, with their groups dropped. */
  private flatten(items: MenuItem[]): MenuItem[] {
    const out: MenuItem[] = [];
    for (const item of items) {
      if (item.items?.length) out.push(...this.flatten(item.items as MenuItem[]));
      else if (item.routerLink) out.push({ ...item, items: undefined });
    }
    return out;
  }

  /** Longest matching route wins, so /app/pharmacy/stock does not light up /app/pharmacy. */
  private activeFlatIndex(items: MenuItem[], url: string): number {
    let best = -1;
    let bestLen = -1;
    items.forEach((item, index) => {
      for (const route of this.collectRoutes(item)) {
        const matches = url === route || url.startsWith(route.endsWith('/') ? route : `${route}/`);
        if (matches && route.length > bestLen) {
          best = index;
          bestLen = route.length;
        }
      }
    });
    return best;
  }
  readonly homeRoute = computed(() => this.menuAccess.landingRoute(this.session.defaultAppRoute()));
  readonly isPlatformUser = this.session.isPlatformUser;
  readonly isSidebarLayout = computed(() => this.navLayout.layoutMode() === 'sidebar');
  readonly isNarrowViewport = signal(false);
  /** False on touch-first devices — sidebar stays expanded instead of hover-only rail. */
  readonly prefersHover = signal(true);
  readonly mobileNavOpen = signal(false);
  readonly showInlineSidebar = computed(
    () => this.isSidebarLayout() && !this.isNarrowViewport(),
  );
  /** < 768px: hamburger drawer replaces the top nav / sidebar. */
  readonly showMobileNavToggle = computed(() => this.isNarrowViewport());
  readonly showTopNav = computed(() => !this.isSidebarLayout() && !this.isNarrowViewport());
  readonly showBranchSwitcher = this.session.showBranchSwitcher;
  readonly showBranchPill = computed(() => this.showBranchSwitcher() && !this.isNarrowViewport());
  readonly canSearchPatients = computed(
    () => !this.isPlatformUser() && this.menuModel().length > 0 && this.menuAccess.canAccessUrl(PATIENT_SEARCH_ROUTE),
  );
  readonly searchShortcutLabel = signal(
    typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform ?? '') ? '⌘K' : 'Ctrl K',
  );
  /** Icon rail by default; expands only while the pointer is over the sidebar (desktop). */
  readonly sidebarHover = signal(false);
  readonly isSidebarCollapsed = computed(
    () =>
      this.isSidebarLayout() &&
      !this.isNarrowViewport() &&
      this.prefersHover() &&
      !this.sidebarHover(),
  );
  // Same product name for everyone; platform users are told apart by the "Dev" badge next to it.
  readonly brandTitle = computed(() => APP_PRODUCT_NAME);
  readonly logoUrl = APP_LOGO_URL;
  readonly brandSubtitle = computed(() =>
    this.isPlatformUser() ? 'Developer console' : APP_PRODUCT_TAGLINE,
  );

  readonly hospitalLogo = signal<string | null>(null);
  readonly hospitalLogoAlt = signal('Hospital logo');

  onSidebarEnter(): void {
    this.sidebarHover.set(true);
  }

  onSidebarLeave(): void {
    this.sidebarHover.set(false);
  }

  toggleMobileNav(): void {
    this.mobileNavOpen.update((open) => !open);
  }

  closeMobileNav(): void {
    this.mobileNavOpen.set(false);
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.mobileNavOpen()) {
      this.closeMobileNav();
    }
  }

  /** Ctrl+K / ⌘K — jump to patient search. */
  @HostListener('document:keydown', ['$event'])
  onGlobalKeydown(event: KeyboardEvent): void {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
    if (event.key !== 'k' && event.key !== 'K') return;
    if (!this.canSearchPatients()) return;
    event.preventDefault();
    this.openPatientSearch();
  }

  openPatientSearch(): void {
    if (!this.canSearchPatients()) return;
    const url = this.router.url.split(/[?#]/)[0];
    if (url !== PATIENT_SEARCH_ROUTE) {
      void this.router.navigateByUrl(PATIENT_SEARCH_ROUTE).then(() => this.focusPageSearch());
    } else {
      this.focusPageSearch();
    }
  }

  /** Focus the first search-like input on the routed page (Patients toolbar), if any. */
  private focusPageSearch(): void {
    if (typeof document === 'undefined') return;
    setTimeout(() => {
      const input = document.querySelector<HTMLInputElement>(
        'main .hms-toolbar-search, main .hms-crud-actions input[type="text"], main .hms-crud-actions input:not([type]), main input[type="search"]',
      );
      input?.focus();
    }, 50);
  }

  /** Delete-style confirmations get the red tile + red accept button. */
  isDangerConfirm(c: Confirmation | null | undefined): boolean {
    if (!c) return false;
    const styleClass = `${c.acceptButtonStyleClass ?? ''} ${(c.acceptButtonProps as { severity?: string } | undefined)?.severity ?? ''}`;
    if (/danger/i.test(styleClass)) return true;
    const text = `${c.header ?? ''} ${c.acceptLabel ?? ''} ${typeof c.message === 'string' ? c.message : ''}`;
    return DANGER_CONFIRM_PATTERN.test(text);
  }

  confirmTitle(c: Confirmation | null | undefined): string {
    return c?.header || (this.isDangerConfirm(c) ? 'Delete record?' : 'Are you sure?');
  }

  confirmAcceptLabel(c: Confirmation | null | undefined): string {
    if (c?.acceptLabel) return c.acceptLabel;
    return this.isDangerConfirm(c) ? 'Delete' : 'Confirm';
  }

  private collectRoutes(item: MenuItem): string[] {
    const own = typeof item.routerLink === 'string' ? [item.routerLink] : [];
    return [...own, ...(item.items ?? []).flatMap((child) => this.collectRoutes(child))];
  }

  constructor() {
    if (typeof window !== 'undefined') {
      const narrowMq = window.matchMedia('(max-width: 768px)');
      const syncNarrow = (): void => {
        this.isNarrowViewport.set(narrowMq.matches);
        if (!narrowMq.matches) {
          this.mobileNavOpen.set(false);
        }
      };
      syncNarrow();
      narrowMq.addEventListener('change', syncNarrow);
      this.destroyRef.onDestroy(() => narrowMq.removeEventListener('change', syncNarrow));

      const hoverMq = window.matchMedia('(hover: hover)');
      const syncHover = (): void => this.prefersHover.set(hoverMq.matches);
      syncHover();
      hoverMq.addEventListener('change', syncHover);
      this.destroyRef.onDestroy(() => hoverMq.removeEventListener('change', syncHover));
    }

    effect(() => {
      if (typeof document === 'undefined') return;
      document.body.style.overflow = this.mobileNavOpen() ? 'hidden' : '';
    });

    afterNextRender(() => {
      if (this.isSidebarLayout()) return;
      this.bindNavScroller();
    });

    toObservable(this.navModel)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        if (this.isSidebarLayout()) return;
        queueMicrotask(() => this.bindNavScroller());
      });

    effect(() => {
      if (!this.showTopNav()) {
        this.teardownNavScroller();
        this.canScrollLeft.set(false);
        this.canScrollRight.set(false);
        return;
      }
      setTimeout(() => this.bindNavScroller());
    });

    this.destroyRef.onDestroy(() => {
      this.teardownNavScroller();
      if (typeof document !== 'undefined') {
        document.body.style.overflow = '';
      }
    });

    this.router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((e) => {
        this.currentUrl.set(e.urlAfterRedirects);
        this.closeMobileNav();
      });
  }

  ngOnInit(): void {
    // Menus and permissions both arrive with the profile, and the route guard has usually
    // requested it already — this shares that request rather than issuing two more.
    this.bootstrap.ensureLoaded().subscribe({
      next: () => this.loadHospitalLogo(),
      error: () => {
        this.menuPermissions.load([]);
        this.messages.add({
          severity: 'error',
          summary: 'Menus',
          detail: 'Could not load your application menu.',
        });
      },
    });
  }

  private loadHospitalLogo(): void {
    if (this.isPlatformUser() || !this.session.user()?.hospitalId) {
      this.hospitalLogo.set(null);
      return;
    }
    this.meApi
      .getMyHospital()
      .pipe(take(1))
      .subscribe({
        next: (hospital) => {
          const logo = hospital.logoBase64?.trim();
          this.hospitalLogo.set(logo || null);
          const name = hospital.name?.trim();
          this.hospitalLogoAlt.set(name ? `${name} logo` : 'Hospital logo');
        },
        error: () => {
          this.hospitalLogo.set(null);
        },
      });
  }

  scrollNav(direction: -1 | 1): void {
    const viewport = this.navViewport;
    const track = this.navTrack;
    if (!viewport || !track) return;

    const step = Math.max(180, Math.round(viewport.clientWidth * 0.6));
    const maxOffset = Math.max(0, track.scrollWidth - viewport.clientWidth);
    this.navOffsetPx = Math.min(maxOffset, Math.max(0, this.navOffsetPx + direction * step));
    this.applyNavTransform();
    this.updateNavScrollState();
  }

  private bindNavScroller(): void {
    if (this.isSidebarLayout()) {
      this.teardownNavScroller();
      this.canScrollLeft.set(false);
      this.canScrollRight.set(false);
      return;
    }

    const viewport = this.navHost()?.nativeElement;
    if (!viewport) {
      this.canScrollLeft.set(false);
      this.canScrollRight.set(false);
      return;
    }

    const track = viewport.querySelector('.p-menubar-root-list') as HTMLElement | null;
    if (!track) {
      this.canScrollLeft.set(false);
      this.canScrollRight.set(false);
      return;
    }

    if (this.navViewport !== viewport || this.navTrack !== track) {
      this.teardownNavScroller();
      this.navViewport = viewport;
      this.navTrack = track;
      this.navOffsetPx = 0;
      this.applyNavTransform();
      this.resizeObserver = new ResizeObserver(() => this.updateNavScrollState());
      this.resizeObserver.observe(viewport);
      this.resizeObserver.observe(track);
    }

    this.updateNavScrollState();
  }

  private applyNavTransform(): void {
    if (!this.navTrack) return;
    this.navTrack.style.transform = `translateX(-${this.navOffsetPx}px)`;
  }

  private updateNavScrollState(): void {
    const viewport = this.navViewport;
    const track = this.navTrack;
    if (!viewport || !track) {
      this.canScrollLeft.set(false);
      this.canScrollRight.set(false);
      return;
    }

    const maxOffset = Math.max(0, track.scrollWidth - viewport.clientWidth);
    if (this.navOffsetPx > maxOffset) {
      this.navOffsetPx = maxOffset;
      this.applyNavTransform();
    }

    this.canScrollLeft.set(this.navOffsetPx > 0);
    this.canScrollRight.set(this.navOffsetPx < maxOffset - 1);
  }

  private teardownNavScroller(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    if (this.navTrack) {
      this.navTrack.style.transform = '';
    }
    this.navViewport = null;
    this.navTrack = null;
    this.navOffsetPx = 0;
  }
}
