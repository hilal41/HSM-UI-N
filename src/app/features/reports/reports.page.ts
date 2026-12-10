import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
  ViewEncapsulation,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { InputTextModule } from 'primeng/inputtext';
import { PaginatorModule, type PaginatorState } from 'primeng/paginator';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { APP_PRODUCT_NAME } from '../../core/brand/app-brand';
import { SurfacePanelComponent } from '../../shared/components/surface-panel/surface-panel.component';
import { AuthSessionService } from '../../core/services/auth-session.service';
import { MenuAccessService } from '../../core/services/menu-access.service';
import { HmsCrudEmptyStateComponent } from '../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import {
  HmsFilterChipsComponent,
  type HmsFilterChip,
} from '../../shared/components/hms-filter-chips/hms-filter-chips.component';
import { HmsStatCardsComponent, type HmsStatCard } from '../../shared/components/hms-stat-cards/hms-stat-cards.component';
import { DashboardModulePulseComponent } from '../dashboard/components/dashboard-module-pulse.component';
import { downloadCsv } from './csv-export.util';
import {
  ReportsDataService,
  type ReportsPeriod,
} from './reports-data.service';
import { HmsDatePipe } from '../../shared/pipes/hms-date.pipe';

type ReportCategory = 'all' | 'Clinical' | 'Finance' | 'Operations';

/** A report that exists in the app (catalog row); shown only when the user can open its route. */
interface ReportCatalogEntry {
  name: string;
  module: string;
  category: Exclude<ReportCategory, 'all'>;
  description: string;
  format: string;
  /** App route; `null` = this page (scrolls to the visit register). */
  route: string | null;
}

const REPORT_CATALOG: ReportCatalogEntry[] = [
  {
    name: 'Visit register & OPD revenue',
    module: 'Clinical',
    category: 'Clinical',
    description: 'Visits, services, discount, net and received per visit for the period below',
    format: 'Screen · Print · CSV',
    route: null,
  },
  {
    name: 'Billing day-end',
    module: 'Billing',
    category: 'Finance',
    description: 'Collections by cashier and method, branch day status, outstanding balance',
    format: 'Screen · Print · CSV',
    route: '/app/billing/reports',
  },
  {
    name: 'Pharmacy reports',
    module: 'Pharmacy',
    category: 'Operations',
    description: 'Expiry, low stock, sales and stock movements',
    format: 'Screen',
    route: '/app/pharmacy/reports',
  },
  {
    name: 'Laboratory reports',
    module: 'Laboratory',
    category: 'Clinical',
    description: 'Lab orders and test volumes',
    format: 'Screen',
    route: '/app/laboratory/reports',
  },
  {
    name: 'IPD reports',
    module: 'IPD',
    category: 'Clinical',
    description: 'Admissions, discharges, active inpatients and bed occupancy',
    format: 'Screen',
    route: '/app/ipd/reports',
  },
  {
    name: 'HR reports',
    module: 'HR',
    category: 'Operations',
    description: 'Headcount by department and status, petty cash by category',
    format: 'Screen · Print · CSV',
    route: '/app/hr/reports',
  },
];

@Component({
  selector: 'app-reports-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [
    HmsDatePipe,
    DecimalPipe,
    FormsModule,
    RouterLink,
    ButtonModule,
    DatePickerModule,
    InputTextModule,
    PaginatorModule,
    TableModule,
    SelectModule,
    SurfacePanelComponent,
    HmsStatCardsComponent,
    HmsFilterChipsComponent,
    HmsCrudEmptyStateComponent,
    DashboardModulePulseComponent,
  ],
  templateUrl: './reports.page.html',
  styleUrl: './reports.page.scss',
})
export class ReportsPage implements OnInit {
  readonly productName = APP_PRODUCT_NAME;
  readonly data = inject(ReportsDataService);
  readonly session = inject(AuthSessionService);
  private readonly menuAccess = inject(MenuAccessService);

  readonly activePeriod = signal<ReportsPeriod>('today');
  readonly showRangeRow = signal(false);
  readonly showBranchFilter = signal(false);
  branchFilterOptions: { label: string; value: number | null }[] = [];
  selectedBranchFilter: number | null = null;
  fromDate: Date | null = null;
  toDate: Date | null = null;

  readonly periodOptions: { label: string; value: ReportsPeriod }[] = [
    { label: 'Today', value: 'today' },
    { label: 'Last 7 days', value: 'week' },
    { label: 'This month', value: 'month' },
    { label: 'Custom range', value: 'range' },
  ];

  /* ---- Report catalog ---- */
  readonly catalogSearch = signal('');
  readonly catalogCategory = signal<ReportCategory>('all');
  readonly exporting = signal(false);

  /** Catalog rows the signed-in user can open (route allowed by their menus). */
  readonly availableReports = computed(() =>
    REPORT_CATALOG.filter((r) => r.route == null || this.menuAccess.canAccessUrl(r.route)),
  );

  readonly catalogChips = computed<HmsFilterChip<ReportCategory>[]>(() => {
    const rows = this.availableReports();
    const count = (c: ReportCategory) => rows.filter((r) => r.category === c).length;
    return [
      { label: 'All', value: 'all', count: rows.length },
      { label: 'Clinical', value: 'Clinical', count: count('Clinical') },
      { label: 'Finance', value: 'Finance', count: count('Finance') },
      { label: 'Operations', value: 'Operations', count: count('Operations') },
    ];
  });

  readonly catalogRows = computed(() => {
    const q = this.catalogSearch().trim().toLowerCase();
    const cat = this.catalogCategory();
    return this.availableReports().filter(
      (r) =>
        (cat === 'all' || r.category === cat) &&
        (!q || r.name.toLowerCase().includes(q) || r.module.toLowerCase().includes(q) || r.description.toLowerCase().includes(q)),
    );
  });

  readonly stats = computed<HmsStatCard[]>(() => {
    const f = this.data.financial();
    const money = (n: number) => (f ? Math.round(n).toLocaleString() : '—');
    const collectedPct = f && f.netAmount ? Math.round((f.totalReceived / f.netAmount) * 100) : null;
    return [
      { label: 'Visits', value: f ? f.visitCount.toLocaleString() : '—', note: f ? this.rangeLabel() : null, tone: 'neutral' },
      {
        label: 'Net revenue',
        value: money(f?.netAmount ?? 0),
        note: f ? `Discount ${money(f.totalDiscount)}` : null,
        tone: 'ok',
      },
      {
        label: 'Received',
        value: money(f?.totalReceived ?? 0),
        note: collectedPct != null ? `${collectedPct}% of net` : null,
        tone: 'ok',
      },
      {
        label: 'Outstanding',
        value: money(f?.outstandingAmount ?? 0),
        note: f ? 'Net minus received' : null,
        tone: f && f.outstandingAmount > 0 ? 'bad' : 'neutral',
      },
    ];
  });

  ngOnInit(): void {
    const branches = this.session.branches();
    this.showBranchFilter.set(branches.length > 1 && this.session.activeBranchId() == null);
    if (this.showBranchFilter()) {
      this.branchFilterOptions = [
        { label: 'All branches', value: null },
        ...branches.map((b) => ({ label: b.name, value: b.id })),
      ];
    }
    this.applyPeriod('today');
  }

  onBranchFilterChange(): void {
    this.data.load(this.activePeriod(), this.fromDate, this.toDate, 1, this.selectedBranchFilter);
  }

  onPeriodSelect(period: ReportsPeriod): void {
    if (period === 'range') {
      this.openRangeRow();
      return;
    }
    this.applyPeriod(period);
  }

  applyPeriod(period: ReportsPeriod): void {
    this.activePeriod.set(period);
    if (period !== 'range') {
      this.showRangeRow.set(false);
    }
    this.data.load(period, this.fromDate, this.toDate, 1, this.selectedBranchFilter);
  }

  openRangeRow(): void {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (!this.fromDate) {
      this.fromDate = new Date(today);
    }
    if (!this.toDate) {
      this.toDate = new Date(today);
    }
    this.showRangeRow.set(true);
    this.activePeriod.set('range');
  }

  closeRangeRow(): void {
    this.showRangeRow.set(false);
  }

  applyRange(): void {
    this.activePeriod.set('range');
    this.data.load('range', this.fromDate, this.toDate, 1, this.selectedBranchFilter);
  }

  onPageChange(event: PaginatorState): void {
    const page = Math.floor((event.first ?? 0) / (event.rows ?? this.data.pageSize())) + 1;
    this.data.loadPage(page);
  }

  /** Loads every visit row in the range (same path as print), then calls `done`. */
  private whenAllRowsLoaded(done: () => void): void {
    this.data.preparePrint();
    const wait = () => {
      if (this.data.printLoading()) {
        requestAnimationFrame(wait);
        return;
      }
      done();
    };
    wait();
  }

  printReport(): void {
    if (this.data.printLoading()) {
      return;
    }
    this.whenAllRowsLoaded(() => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => window.print());
      });
    });
  }

  exportCsv(): void {
    if (this.data.printLoading() || this.exporting()) {
      return;
    }
    this.exporting.set(true);
    this.whenAllRowsLoaded(() => {
      const range = this.data.range();
      downloadCsv(
        `visit-register-${range.fromDate}-to-${range.toDate}`,
        [
          'Visit date',
          'Patient',
          'Phone',
          'Age',
          'Gender',
          'Doctor',
          'Services',
          'Total',
          'Discount',
          'Net',
          'Received',
          'Checkup',
          'Printed',
          'Remarks',
        ],
        this.data.printVisits().map((r) => [
          r.visitDate,
          r.patientName,
          r.phone ?? '',
          r.ageYears,
          r.gender ?? '',
          r.doctorSummary ?? '',
          this.serviceLines(r),
          r.totalAmount,
          r.discountAmount,
          r.netAmount,
          r.receivedAmount,
          r.hasCheckup ? 'Yes' : 'No',
          r.isPrinted ? 'Yes' : 'No',
          r.remarks ?? '',
        ]),
      );
      this.exporting.set(false);
    });
  }

  scrollToRegister(): void {
    document.getElementById('reports-visit-register')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  clearCatalogFilters(): void {
    this.catalogSearch.set('');
    this.catalogCategory.set('all');
  }

  modulePillClass(category: ReportCatalogEntry['category']): string {
    switch (category) {
      case 'Clinical':
        return 'hms-pill hms-pill--info';
      case 'Finance':
        return 'hms-pill hms-pill--warn';
      default:
        return 'hms-pill hms-pill--lab';
    }
  }

  serviceLines(row: { serviceSummary1?: string | null; serviceSummary2?: string | null; extraServiceCount: number }): string {
    const parts = [row.serviceSummary1, row.serviceSummary2].filter(Boolean);
    if (row.extraServiceCount > 0) {
      parts.push(`+${row.extraServiceCount} more`);
    }
    return parts.length ? parts.join('; ') : '—';
  }

  rangeLabel(): string {
    const range = this.data.range();
    return range.fromDate === range.toDate ? range.fromDate : `${range.fromDate} – ${range.toDate}`;
  }

  rangeSubtitle(): string {
    const range = this.data.range();
    if (range.fromDate === range.toDate) {
      return `Visits and billing for ${range.fromDate}`;
    }
    return `Visits and billing from ${range.fromDate} to ${range.toDate}`;
  }
}
