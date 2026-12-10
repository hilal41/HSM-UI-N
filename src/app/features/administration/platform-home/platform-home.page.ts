import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TooltipModule } from 'primeng/tooltip';
import { finalize } from 'rxjs';
import { PlatformApiService } from '../../../core/api/platform-api.service';
import type { HospitalSummaryItem, PlatformSummary } from '../../../core/models/api-contracts';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import {
  HmsFilterChip,
  HmsFilterChipsComponent,
} from '../../../shared/components/hms-filter-chips/hms-filter-chips.component';
import {
  HmsStatCard,
  HmsStatCardsComponent,
} from '../../../shared/components/hms-stat-cards/hms-stat-cards.component';
import { HmsStatePanelComponent } from '../../../shared/components/hms-state-panel/hms-state-panel.component';
import { HmsTableLoadingBodyComponent } from '../../../shared/components/hms-table-loading-body/hms-table-loading-body.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';
import { HmsDatePipe } from '../../../shared/pipes/hms-date.pipe';

@Component({
  selector: 'app-platform-home-page',
  imports: [
    HmsDatePipe,
    FormsModule,
    SurfacePanelComponent,
    HmsStatCardsComponent,
    HmsFilterChipsComponent,
    HmsCrudEmptyStateComponent,
    HmsStatePanelComponent,
    HmsTableLoadingBodyComponent,
    ButtonModule,
    InputTextModule,
    TableModule,
    TagModule,
    TooltipModule,
  ],
  templateUrl: './platform-home.page.html',
  styleUrl: './platform-home.page.scss',
})
export class PlatformHomePage implements OnInit {
  private readonly api = inject(PlatformApiService);
  private readonly messages = inject(MessageService);
  private readonly router = inject(Router);

  summary: PlatformSummary | null = null;
  loading = true;
  errorMessage: string | null = null;

  search = '';
  statusFilter: string | null = null;

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.errorMessage = null;
    this.api
      .getSummary()
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (data) => (this.summary = data),
        error: () => {
          this.errorMessage = 'Unable to load platform summary.';
          this.messages.add({
            severity: 'error',
            summary: 'Platform',
            detail: 'Could not load console summary.',
          });
        },
      });
  }

  get stats(): HmsStatCard[] {
    const s = this.summary;
    if (!s) return [];
    return [
      {
        label: 'Hospitals',
        value: s.totalHospitals.toLocaleString(),
        note: `${s.activeHospitals} active · ${s.suspendedHospitals} suspended · ${s.inactiveHospitals} inactive`,
        tone: 'neutral',
      },
      {
        label: 'Platform users',
        value: s.platformUserCount.toLocaleString(),
        note: 'Developer accounts',
        tone: 'neutral',
      },
      {
        label: 'License packages',
        value: s.licensePackageCount.toLocaleString(),
        note: 'Menu bundles',
        tone: 'neutral',
      },
      {
        label: 'Maintenance',
        value: s.maintenanceMode ? 'On' : 'Off',
        note: s.maintenanceMode ? 'Hospital sign-in is blocked' : 'Hospitals can sign in normally',
        tone: s.maintenanceMode ? 'warn' : 'ok',
      },
    ];
  }

  private get recent(): HospitalSummaryItem[] {
    return this.summary?.recentHospitals ?? [];
  }

  get chips(): HmsFilterChip<string | null>[] {
    const count = (status: string) => this.recent.filter((h) => h.status === status).length;
    return [
      { label: 'All', value: null, count: this.recent.length },
      { label: 'Active', value: 'Active', count: count('Active') },
      { label: 'Suspended', value: 'Suspended', count: count('Suspended') },
      { label: 'Inactive', value: 'Inactive', count: count('Inactive') },
    ];
  }

  private filteredCache: { key: unknown[]; rows: HospitalSummaryItem[] } | null = null;

  /** Memoised so p-table gets a stable array reference between change-detection cycles. */
  get filteredHospitals(): HospitalSummaryItem[] {
    const key = [this.summary, this.search, this.statusFilter];
    const c = this.filteredCache;
    if (c && c.key.every((k, i) => k === key[i])) return c.rows;
    const rows = this.computeFiltered();
    this.filteredCache = { key, rows };
    return rows;
  }

  private computeFiltered(): HospitalSummaryItem[] {
    const q = this.search.trim().toLowerCase();
    return this.recent.filter((h) => {
      if (this.statusFilter && h.status !== this.statusFilter) return false;
      if (!q) return true;
      return h.name.toLowerCase().includes(q) || h.code.toLowerCase().includes(q);
    });
  }

  get hasActiveFilter(): boolean {
    return this.search.trim().length > 0 || this.statusFilter != null;
  }

  clearFilters(): void {
    this.search = '';
    this.statusFilter = null;
  }

  statusSeverity(status: string): 'success' | 'warn' | 'secondary' {
    if (status === 'Active') return 'success';
    if (status === 'Suspended') return 'warn';
    return 'secondary';
  }

  navigate(path: string): void {
    void this.router.navigateByUrl(path);
  }

  openHospital(row: HospitalSummaryItem): void {
    void this.router.navigate(['/app/admin/hospitals/edit', row.id]);
  }

  openMenus(row: HospitalSummaryItem): void {
    void this.router.navigate(['/app/admin/hospitals', row.id, 'menus']);
  }
}
