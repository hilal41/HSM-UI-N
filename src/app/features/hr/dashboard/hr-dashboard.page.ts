import { DecimalPipe } from '@angular/common';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { TableModule } from 'primeng/table';
import { catchError, finalize, of } from 'rxjs';
import { HrApiService } from '../../../core/api/hr-api.service';
import type { HrDashboard, HrStaffSummary } from '../../../core/models/api-contracts';
import { MenuPermissionService } from '../../../core/services/menu-permission.service';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import {
  HmsFilterChipsComponent,
  type HmsFilterChip,
} from '../../../shared/components/hms-filter-chips/hms-filter-chips.component';
import { HmsStatCardsComponent, type HmsStatCard } from '../../../shared/components/hms-stat-cards/hms-stat-cards.component';
import { HmsTableLoadingBodyComponent } from '../../../shared/components/hms-table-loading-body/hms-table-loading-body.component';
import { ModuleDashboardChartsComponent } from '../../../shared/components/module-dashboard-charts/module-dashboard-charts.component';
import type { ModuleChartSeries } from '../../../shared/components/module-dashboard-charts/module-dashboard-charts.component';
import { formatTrendDayLabel } from '../../../shared/components/module-dashboard-shell/module-dashboard-range.util';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';

type BreakdownView = 'department' | 'status';

interface BreakdownRow {
  label: string;
  count: number;
  share: number;
  /** Today's register (department view only). */
  onDuty?: number;
  onLeave?: number;
  absent?: number;
}

@Component({
  selector: 'app-hr-dashboard-page',
  imports: [
    DecimalPipe,
    FormsModule,
    ButtonModule,
    InputTextModule,
    TableModule,
    SurfacePanelComponent,
    HmsStatCardsComponent,
    HmsFilterChipsComponent,
    HmsCrudEmptyStateComponent,
    HmsTableLoadingBodyComponent,
    ModuleDashboardChartsComponent,
  ],
  templateUrl: './hr-dashboard.page.html',
  styleUrl: './hr-dashboard.page.scss',
})
export class HrDashboardPage implements OnInit {
  private readonly api = inject(HrApiService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly router = inject(Router);
  readonly menuPerms = inject(MenuPermissionService);

  loading = true;
  errorMessage: string | null = null;
  stats: HmsStatCard[] = [];
  chartSeries: ModuleChartSeries[] = [];

  staffSummary: HrStaffSummary | null = null;
  staffLoading = true;
  view: BreakdownView = 'department';
  search = '';

  readonly viewChips: HmsFilterChip<BreakdownView>[] = [
    { label: 'By department', value: 'department' },
    { label: 'By status', value: 'status' },
  ];

  get allRows(): BreakdownRow[] {
    const s = this.staffSummary;
    if (!s) return [];
    const total = s.totalStaff || 0;
    const rows =
      this.view === 'department'
        ? s.byDepartment.map((d) => ({
            label: d.departmentName ?? 'Unassigned',
            count: d.count,
            onDuty: d.onDutyToday ?? 0,
            onLeave: d.onLeaveToday ?? 0,
            absent: d.absentToday ?? 0,
          }))
        : s.byStatus.map((d) => ({ label: d.status === 'OnLeave' ? 'On leave' : d.status, count: d.count }));
    return rows
      .map((r) => ({ ...r, share: total ? r.count / total : 0 }))
      .sort((a, b) => b.count - a.count);
  }

  get rows(): BreakdownRow[] {
    const q = this.search.trim().toLowerCase();
    return q ? this.allRows.filter((r) => r.label.toLowerCase().includes(q)) : this.allRows;
  }

  get countText(): string {
    const n = this.rows.length;
    if (this.view === 'department') return `${n} department${n === 1 ? '' : 's'}`;
    return `${n} status${n === 1 ? '' : 'es'}`;
  }

  ngOnInit(): void {
    this.api
      .getDashboard()
      .pipe(
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (data) => {
          this.errorMessage = null;
          this.stats = this.buildStats(data);
          const trend = data.expenseTrend ?? [];
          this.chartSeries = [
            {
              label: 'Approved expenses (7 days)',
              type: 'line',
              labels: trend.map((p) => formatTrendDayLabel(p.date)),
              values: trend.map((p) => p.netAmount),
            },
          ];
          this.cdr.markForCheck();
        },
        error: () => {
          this.errorMessage = 'Could not load HR dashboard.';
          this.cdr.markForCheck();
        },
      });

    this.api
      .getStaffSummary()
      .pipe(
        catchError(() => of(null)),
        finalize(() => {
          this.staffLoading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe((s) => {
        this.staffSummary = s;
        this.cdr.markForCheck();
      });
  }

  /** Today's attendance for a department row: on duty ÷ (on duty + absent). */
  attendancePercent(row: BreakdownRow): number | null {
    const worked = (row.onDuty ?? 0) + (row.absent ?? 0);
    return worked > 0 ? Math.round(((row.onDuty ?? 0) / worked) * 100) : null;
  }

  openAttendance(): void {
    void this.router.navigate(['/app/hr/attendance']);
  }

  addStaff(): void {
    void this.router.navigate(['/app/hr/staff'], { queryParams: { new: 1 } });
  }

  openExpenses(): void {
    void this.router.navigate(['/app/hr/expenses']);
  }

  private buildStats(data: HrDashboard): HmsStatCard[] {
    const money = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const activePct = data.staffCount ? Math.round((data.activeStaff / data.staffCount) * 100) : 0;
    const att = data.attendanceToday;
    // Design E1: Staff · On duty today · Petty cash spent · Pending claims.
    const onDuty: HmsStatCard = att
      ? {
          label: 'On duty today',
          value: att.onDuty,
          note:
            att.marked === 0
              ? 'Register not marked yet'
              : `${att.attendancePercent ?? 0}% · ${att.onLeave} on leave` +
                (att.notMarked > 0 ? ` · ${att.notMarked} unmarked` : ''),
          tone: att.marked === 0 ? 'warn' : 'ok',
        }
      : { label: 'On duty today', value: '—', note: 'Attendance not available', tone: 'neutral' };
    return [
      {
        label: 'Staff',
        value: data.staffCount,
        note: `${data.activeStaff} active · ${activePct}%`,
        tone: 'neutral',
      },
      onDuty,
      {
        label: 'Petty cash spent',
        value: money.format(data.approvedAmountThisMonth),
        note: `${data.approvedExpensesThisMonth} approved this month`,
        tone: 'neutral',
      },
      {
        label: 'Pending claims',
        value: data.pendingExpenses,
        note: 'Awaiting approval',
        tone: data.pendingExpenses > 0 ? 'warn' : 'neutral',
      },
    ];
  }
}
