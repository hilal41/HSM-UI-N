import { DecimalPipe } from '@angular/common';
import { ChangeDetectorRef, Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { MenuItem } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MenuModule } from 'primeng/menu';
import { finalize } from 'rxjs';
import { PharmacyApiService } from '../../../core/api/pharmacy-api.service';
import { MenuAccessService } from '../../../core/services/menu-access.service';
import type { PhrmyDashboard } from '../../../core/models/api-contracts';
import { HMS_COLORS } from '../../../core/theme/hms-colors';
import { HmsStatCardsComponent, type HmsStatCard } from '../../../shared/components/hms-stat-cards/hms-stat-cards.component';
import { ModuleDashboardChartsComponent } from '../../../shared/components/module-dashboard-charts/module-dashboard-charts.component';
import type { ModuleChartSeries } from '../../../shared/components/module-dashboard-charts/module-dashboard-charts.component';
import {
  fillSalesTrendDays,
  formatTrendDayLabel,
} from '../../../shared/components/module-dashboard-shell/module-dashboard-range.util';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';

export type PharmacyDashPeriod = 'today' | 'week' | 'month';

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
    DecimalPipe,
    RouterLink,
    ButtonModule,
    MenuModule,
    SurfacePanelComponent,
    HmsStatCardsComponent,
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

  /**
   * The four things a counter does every day: sell, receive the delivery, check the shelf, close
   * the drawer. A long tile wall reads as clutter — everything else is one tap away on the bar.
   */
  readonly quickLinks: PharmacyQuickLink[] = [
    { route: '/app/pharmacy/dispense', icon: 'pi pi-cart-plus', title: 'New sale', desc: 'Scan, take payment, print' },
    { route: '/app/pharmacy/purchases', icon: 'pi pi-truck', title: 'Receive goods', desc: 'Delivery into stock' },
    { route: '/app/pharmacy/stock', icon: 'pi pi-box', title: 'Stock', desc: 'On hand, batches, expiry' },
    { route: '/app/pharmacy/counter', icon: 'pi pi-wallet', title: 'Close the day', desc: 'Count the drawer' },
  ];

  loading = true;
  errorMessage: string | null = null;
  stats: HmsStatCard[] = [];
  chartSeries: ModuleChartSeries[] = [];
  /** The owner's half of the dashboard: what the shop is worth and what it earned. */
  business: PhrmyDashboard | null = null;

  ngOnInit(): void {
    this.loadDashboard();
  }

  setPeriod(next: PharmacyDashPeriod): void {
    if (this.period() === next) return;
    this.period.set(next);
    this.loadDashboard();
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
          this.stats = this.buildStats(data);
          this.chartSeries = this.buildChartSeries(data);
          this.cdr.markForCheck();
        },
        error: () => {
          this.errorMessage = 'Could not load pharmacy dashboard.';
          this.business = null;
          this.stats = [];
          this.chartSeries = [];
          this.cdr.markForCheck();
        },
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

  /**
   * Two charts, the pair an owner actually reads: what came in day by day, and what is sitting on
   * the shelves. Colours come from the brand palette so the page stays one piece.
   */
  private buildChartSeries(data: PhrmyDashboard): ModuleChartSeries[] {
    const filled = fillSalesTrendDays(data.periodFrom, data.periodTo, data.salesTrend ?? []);
    const badge = this.period() === 'week' ? '7 days' : this.periodLabel();
    const saleCount = data.periodSalesCount ?? filled.reduce((n, r) => n + r.saleCount, 0);
    const series: ModuleChartSeries[] = [];

    if (filled.length) {
      series.push({
        label: 'Money in by day',
        description:
          saleCount > 0
            ? `${saleCount} ${saleCount === 1 ? 'sale' : 'sales'} across the period`
            : 'Takings by day for the selected period',
        badge,
        type: 'bar',
        color: HMS_COLORS.chartPharmacy,
        labels: filled.map((r) => formatTrendDayLabel(r.date)),
        values: filled.map((r) => r.total),
      });
    }

    // Money tied up on the shelves, split the way it matters: what can still be sold, the margin
    // waiting inside it, and anything already expired — which is a straight loss until it goes back.
    const cost = data.stockValueCost ?? 0;
    const expired = data.expiredStockValue ?? 0;
    const sellableCost = Math.max(0, cost - expired);
    const margin = Math.max(0, (data.stockValueSale ?? 0) - cost);
    if (cost > 0 || margin > 0) {
      series.push({
        label: 'What the shelves are worth',
        description: expired > 0 ? 'Expired stock is money waiting to be written off' : 'Stock at cost, and the margin in it',
        badge: 'now',
        type: 'doughnut',
        labels: ['Sellable stock', 'Margin in stock', 'Expired'],
        values: [sellableCost, margin, expired],
        // Navy for what is sound, green for the money to be made on it, red for the loss.
        colors: [HMS_COLORS.chartPrimary, HMS_COLORS.chartPharmacy, HMS_COLORS.chartDanger],
      });
    }

    return series;
  }
}
