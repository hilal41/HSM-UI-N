import { DecimalPipe } from '@angular/common';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { finalize } from 'rxjs';
import { HrApiService } from '../../../core/api/hr-api.service';
import type { HrExpenseSummary, HrStaffSummary } from '../../../core/models/api-contracts';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import {
  HmsFilterChipsComponent,
  type HmsFilterChip,
} from '../../../shared/components/hms-filter-chips/hms-filter-chips.component';
import { HmsStatCardsComponent, type HmsStatCard } from '../../../shared/components/hms-stat-cards/hms-stat-cards.component';
import { HmsTableLoadingBodyComponent } from '../../../shared/components/hms-table-loading-body/hms-table-loading-body.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';
import { downloadCsv } from '../../reports/csv-export.util';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { branchTodayYmd } from '../../../shared/utils/branch-calendar-date.util';
import { HmsMoneyPipe } from '../../../shared/pipes/hms-money.pipe';

type HrReportView = 'exp-category' | 'exp-status' | 'staff-department' | 'staff-status';

/** One normalized report row for the table (label · count · optional amount · share). */
interface HrReportRow {
  label: string;
  count: number;
  amount: number | null;
  share: number;
}

@Component({
  selector: 'app-hr-reports-page',
  imports: [
    HmsMoneyPipe,
    DecimalPipe,
    FormsModule,
    SurfacePanelComponent,
    ButtonModule,
    InputTextModule,
    TableModule,
    TagModule,
    HmsStatCardsComponent,
    HmsFilterChipsComponent,
    HmsCrudEmptyStateComponent,
    HmsTableLoadingBodyComponent,
  ],
  templateUrl: './hr-reports.page.html',
  styleUrl: './hr-reports.page.scss',
})
export class HrReportsPage implements OnInit {
  private readonly api = inject(HrApiService);
  private readonly session = inject(AuthSessionService);
  private readonly messages = inject(MessageService);
  private readonly cdr = inject(ChangeDetectorRef);

  view: HrReportView = 'exp-category';
  search = '';
  from = branchTodayYmd(this.session.branchTimeZone(), -30);
  to = branchTodayYmd(this.session.branchTimeZone());
  expenseSummary: HrExpenseSummary | null = null;
  staffSummary: HrStaffSummary | null = null;
  loadingExpenses = false;
  loadingStaff = false;

  readonly viewChips: HmsFilterChip<HrReportView>[] = [
    { label: 'Expenses by category', value: 'exp-category' },
    { label: 'Expenses by status', value: 'exp-status' },
    { label: 'Staff by department', value: 'staff-department' },
    { label: 'Staff by status', value: 'staff-status' },
  ];

  get isExpenseView(): boolean {
    return this.view === 'exp-category' || this.view === 'exp-status';
  }

  get loading(): boolean {
    return this.isExpenseView ? this.loadingExpenses : this.loadingStaff;
  }

  get stats(): HmsStatCard[] {
    const staff = this.staffSummary;
    const exp = this.expenseSummary;
    const statusRow = (s: string) => exp?.byStatus.find((r) => r.status === s);
    const approved = statusRow('Approved');
    const pending = statusRow('Submitted');
    const active = staff?.byStatus.find((r) => r.status === 'Active')?.count ?? 0;
    const money = (n: number) =>
      new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
    const approvedCount = approved?.count ?? 0;
    return [
      {
        label: 'Headcount',
        value: staff ? staff.totalStaff : '—',
        note: staff ? `${active} active` : null,
        tone: 'neutral',
      },
      {
        label: 'Approved spend',
        value: exp ? money(exp.approvedTotal) : '—',
        note: exp ? `${approvedCount} approved claim${approvedCount === 1 ? '' : 's'}` : null,
        tone: 'ok',
      },
      {
        label: 'Pending claims',
        value: exp ? (pending?.count ?? 0) : '—',
        note: exp ? `${money(pending?.totalAmount ?? 0)} awaiting approval` : null,
        tone: (pending?.count ?? 0) > 0 ? 'warn' : 'neutral',
      },
      {
        label: 'Avg approved claim',
        value: exp ? money(approvedCount ? exp.approvedTotal / approvedCount : 0) : '—',
        note: exp ? `${this.from} – ${this.to}` : null,
        tone: 'neutral',
      },
    ];
  }

  get allRows(): HrReportRow[] {
    switch (this.view) {
      case 'exp-category': {
        const rows = this.expenseSummary?.byCategory ?? [];
        const total = rows.reduce((s, r) => s + r.totalAmount, 0);
        return rows.map((r) => ({
          label: r.categoryName,
          count: r.count,
          amount: r.totalAmount,
          share: total ? r.totalAmount / total : 0,
        }));
      }
      case 'exp-status': {
        const rows = this.expenseSummary?.byStatus ?? [];
        const total = rows.reduce((s, r) => s + r.totalAmount, 0);
        return rows.map((r) => ({
          label: r.status === 'Submitted' ? 'Pending' : r.status,
          count: r.count,
          amount: r.totalAmount,
          share: total ? r.totalAmount / total : 0,
        }));
      }
      case 'staff-department': {
        const rows = this.staffSummary?.byDepartment ?? [];
        const total = this.staffSummary?.totalStaff || rows.reduce((s, r) => s + r.count, 0);
        return rows.map((r) => ({
          label: r.departmentName ?? 'Unassigned',
          count: r.count,
          amount: null,
          share: total ? r.count / total : 0,
        }));
      }
      case 'staff-status': {
        const rows = this.staffSummary?.byStatus ?? [];
        const total = this.staffSummary?.totalStaff || rows.reduce((s, r) => s + r.count, 0);
        return rows.map((r) => ({
          label: r.status === 'OnLeave' ? 'On leave' : r.status,
          count: r.count,
          amount: null,
          share: total ? r.count / total : 0,
        }));
      }
    }
  }

  get rows(): HrReportRow[] {
    const q = this.search.trim().toLowerCase();
    return q ? this.allRows.filter((r) => r.label.toLowerCase().includes(q)) : this.allRows;
  }

  get labelHeader(): string {
    switch (this.view) {
      case 'exp-category':
        return 'Category';
      case 'staff-department':
        return 'Department';
      default:
        return 'Status';
    }
  }

  get searchPlaceholder(): string {
    return `${this.labelHeader}…`;
  }

  get countText(): string {
    const n = this.rows.length;
    const noun =
      this.view === 'exp-category' ? 'categor' : this.view === 'staff-department' ? 'department' : 'status';
    if (noun === 'categor') return `${n} ${n === 1 ? 'category' : 'categories'}`;
    if (noun === 'status') return `${n} ${n === 1 ? 'status' : 'statuses'}`;
    return `${n} ${noun}${n === 1 ? '' : 's'}`;
  }

  ngOnInit(): void {
    this.loadExpenses();
    this.loadStaff();
  }

  loadExpenses(): void {
    this.loadingExpenses = true;
    this.api
      .getExpenseSummary(this.from, this.to)
      .pipe(
        finalize(() => {
          this.loadingExpenses = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (res) => {
          this.expenseSummary = res;
          this.cdr.markForCheck();
        },
        error: () =>
          this.messages.add({ severity: 'error', summary: 'HR Reports', detail: 'Expense summary failed.' }),
      });
  }

  loadStaff(): void {
    this.loadingStaff = true;
    this.api
      .getStaffSummary()
      .pipe(
        finalize(() => {
          this.loadingStaff = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (res) => {
          this.staffSummary = res;
          this.cdr.markForCheck();
        },
        error: () =>
          this.messages.add({ severity: 'error', summary: 'HR Reports', detail: 'Staff summary failed.' }),
      });
  }

  onViewChange(view: HrReportView): void {
    this.view = view;
    this.search = '';
  }

  exportCsv(): void {
    const rows = this.rows;
    if (!rows.length) {
      this.messages.add({ severity: 'info', summary: 'Export', detail: 'Nothing to export for this view.' });
      return;
    }
    const share = (r: HrReportRow) => `${Math.round(r.share * 100)}%`;
    if (this.isExpenseView) {
      downloadCsv(
        `hr-${this.view}-${this.from}-to-${this.to}`,
        [this.labelHeader, 'Claims', 'Amount', 'Share'],
        rows.map((r) => [r.label, r.count, r.amount?.toFixed(2) ?? '', share(r)]),
      );
    } else {
      downloadCsv(
        `hr-${this.view}`,
        [this.labelHeader, 'Staff', 'Share'],
        rows.map((r) => [r.label, r.count, share(r)]),
      );
    }
  }

  print(): void {
    window.print();
  }
}
