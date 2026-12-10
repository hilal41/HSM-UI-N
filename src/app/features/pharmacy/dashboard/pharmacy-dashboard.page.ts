import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectorRef, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import type { MenuItem } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MenuModule } from 'primeng/menu';
import { TableModule } from 'primeng/table';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import { PharmacyApiService } from '../../../core/api/pharmacy-api.service';
import { MenuAccessService } from '../../../core/services/menu-access.service';
import type {
  PhrmyBatch,
  PhrmyDashboard,
  PhrmySalesReportRow,
  PhrmyStockRow,
  PhrmyTopSellerRow,
} from '../../../core/models/api-contracts';
import { HMS_COLORS } from '../../../core/theme/hms-colors';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import {
  HmsFilterChipsComponent,
  type HmsFilterChip,
} from '../../../shared/components/hms-filter-chips/hms-filter-chips.component';
import { HmsStatCardsComponent, type HmsStatCard } from '../../../shared/components/hms-stat-cards/hms-stat-cards.component';
import { HmsTableLoadingBodyComponent } from '../../../shared/components/hms-table-loading-body/hms-table-loading-body.component';
import { ModuleDashboardChartsComponent } from '../../../shared/components/module-dashboard-charts/module-dashboard-charts.component';
import type { ModuleChartSeries } from '../../../shared/components/module-dashboard-charts/module-dashboard-charts.component';
import {
  fillSalesTrendDays,
  formatTrendDayLabel,
} from '../../../shared/components/module-dashboard-shell/module-dashboard-range.util';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';

export type PharmacyDashPeriod = 'today' | 'week' | 'month';
type DashView = 'days' | 'low' | 'expiring' | 'top';

const PERIOD_LABELS: Record<PharmacyDashPeriod, string> = {
  today: 'Today',
  week: 'This week',
  month: 'This month',
};

interface PharmacyQuickLink {
  route: string;
  icon: string;
  title: string;
  desc: string;
}

@Component({
  selector: 'app-pharmacy-dashboard-page',
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    RouterLink,
    ButtonModule,
    InputTextModule,
    MenuModule,
    TableModule,
    SurfacePanelComponent,
    HmsStatCardsComponent,
    HmsFilterChipsComponent,
    HmsCrudEmptyStateComponent,
    HmsTableLoadingBodyComponent,
    ModuleDashboardChartsComponent,
  ],
  templateUrl: './pharmacy-dashboard.page.html',
  styleUrl: './pharmacy-dashboard.page.scss',
})
export class PharmacyDashboardPage implements OnInit {
  private readonly api = inject(PharmacyApiService);
  private readonly menuAccess = inject(MenuAccessService);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly period = signal<PharmacyDashPeriod>('week');
  readonly periodLabel = computed(() => PERIOD_LABELS[this.period()]);

  readonly subtitle = computed(() => {
    switch (this.period()) {
      case 'today':
        return 'Sales, stock health, and queue — today';
      case 'month':
        return 'Sales, stock health, and queue — this month';
      default:
        return 'Sales, stock health, and queue — this week';
    }
  });

  readonly periodMenu: MenuItem[] = (Object.keys(PERIOD_LABELS) as PharmacyDashPeriod[]).map((key) => ({
    label: PERIOD_LABELS[key],
    command: () => this.setPeriod(key),
  }));

  /**
   * Only the pages this business actually has. A medical store is not licensed for the
   * prescription queue — it fills from doctors inside the system — so it is never offered.
   */
  get visibleQuickLinks(): PharmacyQuickLink[] {
    return this.quickLinks.filter((link) => this.menuAccess.canAccessUrl(link.route));
  }

  /** The prescription queue only means something where doctors prescribe in the system. */
  get showRxQueue(): boolean {
    return this.menuAccess.canAccessUrl('/app/pharmacy/rx-queue');
  }

  readonly quickLinks: PharmacyQuickLink[] = [
    { route: '/app/pharmacy/dispense', icon: 'pi pi-cart-plus', title: 'Dispense', desc: 'Fill prescriptions and OTC sales' },
    { route: '/app/pharmacy/rx-queue', icon: 'pi pi-inbox', title: 'Rx queue', desc: 'Pending prescriptions' },
    { route: '/app/pharmacy/purchases', icon: 'pi pi-truck', title: 'Receive goods', desc: 'Goods receipt and purchase orders' },
    { route: '/app/pharmacy/stock', icon: 'pi pi-box', title: 'Stock', desc: 'Inventory levels and batches' },
    { route: '/app/pharmacy/suppliers', icon: 'pi pi-building', title: 'Suppliers', desc: 'Vendor directory' },
    { route: '/app/pharmacy/sales', icon: 'pi pi-shopping-bag', title: 'Sales', desc: 'Completed sale history' },
    { route: '/app/pharmacy/returns', icon: 'pi pi-replay', title: 'Returns', desc: 'Customer and supplier returns' },
    { route: '/app/pharmacy/reports', icon: 'pi pi-chart-bar', title: 'Reports', desc: 'Expiring, low stock, and sales' },
  ];

  loading = true;
  alertsLoading = true;
  errorMessage: string | null = null;
  stats: HmsStatCard[] = [];
  chartSeries: ModuleChartSeries[] = [];

  view: DashView = 'days';
  search = '';
  dayRows: PhrmySalesReportRow[] = [];
  private periodTotal = 0;
  lowStock: PhrmyStockRow[] = [];
  expiring: PhrmyBatch[] = [];
  topSellers: PhrmyTopSellerRow[] = [];
  /** The owner's half of the dashboard: what the shop is worth and what it earned. */
  business: PhrmyDashboard | null = null;

  get viewChips(): HmsFilterChip<DashView>[] {
    return [
      { label: 'Sales by day', value: 'days', count: this.loading ? null : this.dayRows.length },
      { label: 'Low stock', value: 'low', count: this.alertsLoading ? null : this.lowStock.length },
      { label: 'Expiring', value: 'expiring', count: this.alertsLoading ? null : this.expiring.length },
      { label: 'Fast movers', value: 'top', count: this.loading ? null : this.topSellers.length },
    ];
  }

  private matches(name: string | null | undefined): boolean {
    const q = this.search.trim().toLowerCase();
    return !q || (name ?? '').toLowerCase().includes(q);
  }

  get lowRows(): PhrmyStockRow[] {
    return this.lowStock.filter((r) => this.matches(r.medicineName) || this.matches(r.medicineCode));
  }

  get expiringRows(): PhrmyBatch[] {
    return this.expiring.filter((r) => this.matches(r.medicineName));
  }

  get countText(): string {
    switch (this.view) {
      case 'days':
        return this.loading ? 'Loading…' : `${this.dayRows.length} days · ${this.periodLabel().toLowerCase()}`;
      case 'low':
        return this.alertsLoading ? 'Loading…' : `${this.lowRows.length} below reorder level`;
      case 'top':
        return this.loading ? 'Loading…' : `${this.topRows.length} fastest moving · ${this.periodLabel().toLowerCase()}`;
      default:
        return this.alertsLoading ? 'Loading…' : `${this.expiringRows.length} batches · next 90 days`;
    }
  }

  ngOnInit(): void {
    this.loadDashboard();
    this.loadAlerts();
  }

  setPeriod(next: PharmacyDashPeriod): void {
    if (this.period() === next) return;
    this.period.set(next);
    this.loadDashboard();
  }

  setView(next: DashView): void {
    if (next !== 'days' && next !== 'low' && next !== 'expiring' && next !== 'top') return;
    this.view = next;
  }

  get topRows(): PhrmyTopSellerRow[] {
    return this.topSellers.filter((r) => this.matches(r.medicineName));
  }

  /** Sale value of the stock on the shelves, less what it cost — the margin sitting in stock. */
  get stockMargin(): number {
    const b = this.business;
    if (!b) return 0;
    return (b.stockValueSale ?? 0) - (b.stockValueCost ?? 0);
  }

  get paymentMixText(): string {
    const mix = (this.business?.paymentMix ?? []).filter((m) => m.amount !== 0);
    if (mix.length === 0) return 'No money taken yet';
    return mix
      .map((m) => `${m.method === 'BankTransfer' ? 'Bank' : m.method} ${m.amount.toFixed(0)}`)
      .join(' · ');
  }

  share(row: PhrmySalesReportRow): number {
    return this.periodTotal > 0 ? (row.total / this.periodTotal) * 100 : 0;
  }

  daysLeft(expiry: string): number {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const d = new Date(expiry.slice(0, 10) + 'T00:00:00');
    return Math.round((d.getTime() - today.getTime()) / 86400000);
  }

  loadDashboard(): void {
    this.loading = true;
    this.errorMessage = null;
    this.cdr.markForCheck();

    this.api
      .getDashboard(this.period())
      .pipe(
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (data) => {
          this.errorMessage = null;
          this.business = data;
          this.topSellers = data.topSellers ?? [];
          this.stats = this.buildStats(data);
          this.chartSeries = this.buildChartSeries(data);
          const filled = fillSalesTrendDays(data.periodFrom, data.periodTo, data.salesTrend ?? []);
          this.dayRows = [...filled].reverse();
          this.periodTotal = filled.reduce((s, r) => s + (r.total || 0), 0);
          this.cdr.markForCheck();
        },
        error: () => {
          this.errorMessage = 'Could not load pharmacy dashboard.';
          this.business = null;
          this.topSellers = [];
          this.stats = [];
          this.chartSeries = [];
          this.dayRows = [];
          this.cdr.markForCheck();
        },
      });
  }

  private loadAlerts(): void {
    this.alertsLoading = true;
    forkJoin({
      low: this.api.getLowStock().pipe(catchError(() => of([] as PhrmyStockRow[]))),
      expiring: this.api.getExpiring(90).pipe(catchError(() => of([] as PhrmyBatch[]))),
    })
      .pipe(
        finalize(() => {
          this.alertsLoading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe(({ low, expiring }) => {
        this.lowStock = low;
        this.expiring = [...expiring].sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
      });
  }

  private buildStats(data: PhrmyDashboard): HmsStatCard[] {
    const money = (n: number) =>
      (n ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const periodLabel = this.periodLabel().toLowerCase();
    const salesNote =
      this.period() === 'today'
        ? `${data.todaySalesCount ?? 0} sales`
        : `${data.periodSalesCount ?? 0} sales · ${money(data.todaySalesTotal)} today`;
    const profit = data.periodGrossProfit ?? 0;
    const owed = data.customerOutstanding ?? 0;
    return [
      {
        label: `Sales ${periodLabel}`,
        value: money(data.periodSalesTotal ?? data.todaySalesTotal),
        note: salesNote,
        tone: 'ok',
      },
      {
        label: `Profit ${periodLabel}`,
        value: money(profit),
        note: 'sales less the cost of what went out',
        tone: profit >= 0 ? 'ok' : 'bad',
      },
      {
        label: 'Stock value',
        value: money(data.stockValueCost ?? 0),
        note:
          (data.expiredStockValue ?? 0) > 0
            ? `${money(data.expiredStockValue ?? 0)} of it expired`
            : 'money on the shelves, at cost',
        tone: (data.expiredStockValue ?? 0) > 0 ? 'warn' : 'neutral',
      },
      {
        label: 'On khata',
        value: money(owed),
        note:
          (data.customerOutstandingCount ?? 0) > 0
            ? `${data.customerOutstandingCount} customers owe you`
            : 'nothing outstanding',
        tone: owed > 0 ? 'warn' : 'ok',
      },
      {
        label: 'Low stock',
        value: data.lowStockCount,
        note: 'below reorder level',
        tone: data.lowStockCount > 0 ? 'bad' : 'ok',
      },
      {
        label: 'Expiring soon',
        value: data.expiringSoonCount,
        note: 'batches nearing expiry',
        tone: data.expiringSoonCount > 0 ? 'warn' : 'ok',
      },
    ];
  }

  private buildChartSeries(data: PhrmyDashboard): ModuleChartSeries[] {
    const filled = fillSalesTrendDays(data.periodFrom, data.periodTo, data.salesTrend ?? []);
    if (!filled.length) return [];

    const badge = this.period() === 'week' ? '7 days' : this.periodLabel();
    const saleCount = data.periodSalesCount ?? filled.reduce((n, r) => n + r.saleCount, 0);

    return [
      {
        label: 'Sales count',
        description: 'Daily completed sales across the period',
        badge,
        type: 'line',
        fill: true,
        labels: filled.map((r) => formatTrendDayLabel(r.date)),
        values: filled.map((r) => r.saleCount),
      },
      {
        label: 'Sales revenue',
        description:
          saleCount > 0 ? `${saleCount} sales in the selected period` : 'Net sales by day for the selected period',
        badge,
        type: 'bar',
        color: HMS_COLORS.chartPharmacy,
        labels: filled.map((r) => formatTrendDayLabel(r.date)),
        values: filled.map((r) => r.total),
      },
    ];
  }
}
