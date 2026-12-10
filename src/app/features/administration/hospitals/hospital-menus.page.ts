import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { FormsModule } from '@angular/forms';
import { MenuItem } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MenuModule } from 'primeng/menu';
import { TableModule } from 'primeng/table';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { finalize, forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { HospitalsApiService } from '../../../core/api/hospitals-api.service';
import { MenusApiService } from '../../../core/api/menus-api.service';
import { PlatformApiService } from '../../../core/api/platform-api.service';
import type { AppMenuTree, Hospital, MenuPackage } from '../../../core/models/api-contracts';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import {
  countRoutableMenus,
  flattenMenuTree,
} from '../../../shared/components/hospital-menu-picker/hospital-menu.utils';
import { HmsBlockSkeletonComponent } from '../../../shared/components/hms-block-skeleton/hms-block-skeleton.component';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import {
  HmsFilterChip,
  HmsFilterChipsComponent,
} from '../../../shared/components/hms-filter-chips/hms-filter-chips.component';
import { HmsStatePanelComponent } from '../../../shared/components/hms-state-panel/hms-state-panel.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';
import { apiErrorMessage } from '../../../shared/utils/crud-page.state';

@Component({
  selector: 'app-hospital-menus-page',
  imports: [
    FormsModule,
    RouterLink,
    SurfacePanelComponent,
    HmsBlockSkeletonComponent,
    HmsCrudEmptyStateComponent,
    HmsFilterChipsComponent,
    HmsStatePanelComponent,
    InputTextModule,
    MenuModule,
    TableModule,
    ToggleSwitchModule,
    ButtonModule,
  ],
  templateUrl: './hospital-menus.page.html',
  styleUrl: './hospital-menus.page.scss',
})
export class HospitalMenusPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(HospitalsApiService);
  private readonly menusApi = inject(MenusApiService);
  private readonly platformApi = inject(PlatformApiService);
  private readonly session = inject(AuthSessionService);
  private readonly messages = inject(MessageService);
  private readonly confirm = inject(ConfirmationService);

  hospitalId: number | null = null;
  hospital: Hospital | null = null;
  menuTree: AppMenuTree[] = [];
  packages: MenuPackage[] = [];
  selectedMenuIds = signal<number[]>([]);

  loading = true;
  saving = false;
  applyingPackageId: number | null = null;
  loadError: string | null = null;

  readonly isPlatformUser = this.session.isPlatformUser;

  /** Menu ids licensed on the server (last loaded / applied) — drives the "Licensed" column. */
  savedMenuIds = new Set<number>();
  search = '';
  accessFilter: 'all' | 'enabled' | 'disabled' = 'all';
  expandedRows: Record<string, boolean> = {};
  packageMenuItems: MenuItem[] = [];

  readonly selectedSet = computed(() => new Set(this.selectedMenuIds()));

  readonly selectedCount = computed(() =>
    countRoutableMenus(this.menuTree, this.selectedMenuIds()),
  );

  readonly totalRoutable = computed(() =>
    flattenMenuTree(this.menuTree).filter((m) => !!m.route?.trim()).length,
  );

  readonly selectedPercent = computed(() => {
    const total = this.totalRoutable();
    if (total <= 0) return 0;
    return Math.round((this.selectedCount() / total) * 100);
  });

  readonly licensedGroupCount = computed(() => {
    const ids = new Set(this.selectedMenuIds());
    return this.menuTree.filter((group) =>
      (group.children ?? []).some((c) => !!c.route?.trim() && ids.has(c.id)),
    ).length;
  });

  readonly totalGroups = computed(
    () =>
      this.menuTree.filter((g) => (g.children ?? []).some((c) => !!c.route?.trim())).length,
  );

  ngOnInit(): void {
    const idParam = this.route.snapshot.paramMap.get('id');
    this.hospitalId = idParam != null && /^\d+$/.test(idParam) ? Number(idParam) : null;

    if (this.hospitalId == null) {
      this.loadError = 'Invalid hospital.';
      this.loading = false;
      return;
    }

    forkJoin({
      hospital: this.api.getById(this.hospitalId),
      menus: this.api.getMenus(this.hospitalId),
      tree: this.menusApi.getTree(true),
      packages: this.isPlatformUser()
        ? this.platformApi.getPackages(true).pipe(catchError(() => of([] as MenuPackage[])))
        : of([] as MenuPackage[]),
    })
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: ({ hospital, menus, tree, packages }) => {
          this.hospital = hospital;
          this.menuTree = tree;
          this.packages = packages.filter((p) => p.isActive);
          const ids = menus.length
            ? menus.map((m) => m.id)
            : (hospital.enabledMenus?.map((m) => m.id) ?? []);
          this.selectedMenuIds.set(ids);
          this.savedMenuIds = new Set(ids);
          this.packageMenuItems = this.buildPackageMenu();
        },
        error: () => {
          this.loadError = 'Could not load hospital menus.';
        },
      });
  }

  onSelectionChange(ids: number[]): void {
    this.selectedMenuIds.set(ids);
  }

  statusSeverity(status: string | undefined): 'success' | 'warn' | 'secondary' {
    if (status === 'Active') return 'success';
    if (status === 'Suspended') return 'warn';
    return 'secondary';
  }

  selectAll(): void {
    const ids = flattenMenuTree(this.menuTree)
      .filter((m) => !!m.route?.trim())
      .map((m) => m.id);
    this.selectedMenuIds.set(ids);
  }

  clearAll(): void {
    this.confirm.confirm({
      message: 'Clear all licensed menus for this hospital? Nothing is saved until you click <b>Save menus</b>.',
      header: 'Remove all menus?',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Remove all',
      rejectLabel: 'Cancel',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => this.selectedMenuIds.set([]),
    });
  }

  applyPackage(pkg: MenuPackage): void {
    if (this.hospitalId == null) return;
    this.confirm.confirm({
      message: `Replace this hospital’s licensed menus with the “${pkg.name}” package (${pkg.menuIds.length} pages)?`,
      header: 'Apply license package?',
      icon: 'pi pi-box',
      acceptLabel: 'Apply package',
      rejectLabel: 'Cancel',
      accept: () => {
        this.applyingPackageId = pkg.id;
        this.platformApi
          .applyPackage(pkg.id, this.hospitalId!, { replaceExisting: true })
          .pipe(finalize(() => (this.applyingPackageId = null)))
          .subscribe({
            next: () => {
              this.selectedMenuIds.set([...(pkg.menuIds ?? [])]);
              this.savedMenuIds = new Set(pkg.menuIds ?? []);
              this.messages.add({
                severity: 'success',
                summary: 'Package applied',
                detail: `“${pkg.name}” menus are now licensed. Save if you make further edits.`,
              });
            },
            error: (err: unknown) => {
              this.messages.add({
                severity: 'error',
                summary: 'Error',
                detail: apiErrorMessage(err, 'Could not apply package.'),
              });
            },
          });
      },
    });
  }

  usePackageLocally(pkg: MenuPackage): void {
    this.selectedMenuIds.set([...(pkg.menuIds ?? [])]);
    this.messages.add({
      severity: 'info',
      summary: 'Package loaded',
      detail: `Selection set to “${pkg.name}”. Click Save menus to persist.`,
    });
  }

  // -- Table (module -> pages) ------------------------------------------------

  private buildPackageMenu(): MenuItem[] {
    return this.packages.map((pkg) => ({
      label: pkg.name + ' · ' + pkg.menuIds.length + ' pages',
      items: [
        {
          label: 'Load into selection',
          icon: 'pi pi-eye',
          command: () => this.usePackageLocally(pkg),
        },
        {
          label: 'Apply & save now',
          icon: 'pi pi-box',
          command: () => {
            if (this.applyingPackageId == null) this.applyPackage(pkg);
          },
        },
      ],
    }));
  }

  routablePages(group: AppMenuTree): AppMenuTree[] {
    return (group.children ?? []).filter((c) => !!c.route?.trim());
  }

  get modules(): AppMenuTree[] {
    return this.menuTree.filter((g) => this.routablePages(g).length > 0);
  }

  enabledPageCount(group: AppMenuTree): number {
    const set = this.selectedSet();
    return this.routablePages(group).filter((c) => set.has(c.id)).length;
  }

  licensedPageCount(group: AppMenuTree): number {
    return this.routablePages(group).filter((c) => this.savedMenuIds.has(c.id)).length;
  }

  isModuleEnabled(group: AppMenuTree): boolean {
    return this.enabledPageCount(group) > 0;
  }

  isModuleFull(group: AppMenuTree): boolean {
    const pages = this.routablePages(group);
    return pages.length > 0 && this.enabledPageCount(group) === pages.length;
  }

  private matchesSearch(menu: AppMenuTree, q: string): boolean {
    return (
      menu.label.toLowerCase().includes(q) ||
      menu.code.toLowerCase().includes(q) ||
      (menu.route ?? '').toLowerCase().includes(q)
    );
  }

  visiblePages(group: AppMenuTree): AppMenuTree[] {
    const q = this.search.trim().toLowerCase();
    const pages = this.routablePages(group);
    if (!q || this.matchesSearch(group, q)) return pages;
    return pages.filter((p) => this.matchesSearch(p, q));
  }

  private filteredCache: { key: unknown[]; rows: AppMenuTree[] } | null = null;

  /** Memoised so p-table gets a stable array reference between change-detection cycles. */
  get filteredModules(): AppMenuTree[] {
    const key = [this.menuTree, this.search, this.accessFilter, this.selectedMenuIds()];
    const c = this.filteredCache;
    if (c && c.key.every((k, i) => k === key[i])) return c.rows;
    const rows = this.computeFilteredModules();
    this.filteredCache = { key, rows };
    return rows;
  }

  private computeFilteredModules(): AppMenuTree[] {
    const q = this.search.trim().toLowerCase();
    return this.modules.filter((g) => {
      if (this.accessFilter === 'enabled' && !this.isModuleEnabled(g)) return false;
      if (this.accessFilter === 'disabled' && this.isModuleEnabled(g)) return false;
      if (!q) return true;
      return this.matchesSearch(g, q) || this.visiblePages(g).length > 0;
    });
  }

  get accessChips(): HmsFilterChip<'all' | 'enabled' | 'disabled'>[] {
    const all = this.modules;
    const enabled = all.filter((g) => this.isModuleEnabled(g)).length;
    return [
      { label: 'All modules', value: 'all', count: all.length },
      { label: 'Enabled', value: 'enabled', count: enabled },
      { label: 'Disabled', value: 'disabled', count: all.length - enabled },
    ];
  }

  onAccessFilter(value: 'all' | 'enabled' | 'disabled' | null | undefined): void {
    this.accessFilter = value ?? 'all';
  }

  onSearchChange(): void {
    if (this.search.trim()) {
      const next: Record<string, boolean> = {};
      this.filteredModules.forEach((g) => (next[String(g.id)] = true));
      this.expandedRows = next;
    }
  }

  clearFilters(): void {
    this.search = '';
    this.accessFilter = 'all';
  }

  get hasActiveFilter(): boolean {
    return this.search.trim().length > 0 || this.accessFilter !== 'all';
  }

  get hasUnsavedChanges(): boolean {
    const current = this.selectedSet();
    if (current.size !== this.savedMenuIds.size) return true;
    for (const id of current) if (!this.savedMenuIds.has(id)) return true;
    return false;
  }

  setModuleAccess(group: AppMenuTree, enabled: boolean): void {
    const next = new Set(this.selectedSet());
    for (const page of this.routablePages(group)) {
      if (enabled) next.add(page.id);
      else next.delete(page.id);
    }
    this.selectedMenuIds.set([...next].sort((a, b) => a - b));
  }

  setPageAccess(page: AppMenuTree, enabled: boolean): void {
    const next = new Set(this.selectedSet());
    if (enabled) next.add(page.id);
    else next.delete(page.id);
    this.selectedMenuIds.set([...next].sort((a, b) => a - b));
  }

  cancel(): void {
    void this.router.navigate(['/app/admin/hospitals']);
  }

  save(): void {
    if (this.hospitalId == null) return;

    if (this.selectedCount() === 0) {
      this.messages.add({
        severity: 'warn',
        summary: 'Validation',
        detail: 'Select at least one allowed menu.',
      });
      return;
    }

    this.saving = true;
    this.api
      .setMenus(this.hospitalId, { menuIds: this.selectedMenuIds() })
      .pipe(finalize(() => (this.saving = false)))
      .subscribe({
        next: () => {
          this.messages.add({
            severity: 'success',
            summary: 'Licenses saved',
            detail:
              'Allowed menus updated. Administrator role synced automatically; other roles may need review under Roles.',
          });
          void this.router.navigate(['/app/admin/hospitals']);
        },
        error: (err: unknown) =>
          this.messages.add({
            severity: 'error',
            summary: 'Error',
            detail: apiErrorMessage(err, 'Could not save menus.'),
          }),
      });
  }
}
