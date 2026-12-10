import { DecimalPipe } from '@angular/common';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import type { MenuItem } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MenuModule } from 'primeng/menu';
import { TableModule } from 'primeng/table';
import { finalize, forkJoin } from 'rxjs';
import { PatientVisitsApiService } from '../../../core/api/patient-visits-api.service';
import type {
  FinancialSummaryResponse,
  FinancialTrendPoint,
  ServiceSalesItem,
} from '../../../core/models/api-contracts';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import {
  HmsFilterChipsComponent,
  type HmsFilterChip,
} from '../../../shared/components/hms-filter-chips/hms-filter-chips.component';
import {
  HmsStatCardsComponent,
  type HmsStatCard,
} from '../../../shared/components/hms-stat-cards/hms-stat-cards.component';
import { HmsTableLoadingBodyComponent } from '../../../shared/components/hms-table-loading-body/hms-table-loading-body.component';
import { ModuleDashboardChartsComponent } from '../../../shared/components/module-dashboard-charts/module-dashboard-charts.component';
import type { ModuleChartSeries } from '../../../shared/components/module-dashboard-charts/module-dashboard-charts.component';
import { formatTrendDayLabel } from '../../../shared/components/module-dashboard-shell/module-dashboard-range.util';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';

type RangeKey = 'today' | '7d' | '30d';
type Breakdown = 'service' | 'day';

interface DateRange {
  fromDate: string;
  toDate: string;
}

const RANGE_LABELS: Record<RangeKey, string> = {
  today: 'Today',
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
};

const RANGE_DAYS: Record<RangeKey, number> = { today: 1, '7d': 7, '30d': 30 };

function toYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Current period ending today and the equal-length period right before it. */
function rangesFor(key: RangeKey): { current: DateRange; prior: DateRange } {
  const days = RANGE_DAYS[key];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const from = new Date(today);
  from.setDate(from.getDate() - (days - 1));
  const priorTo = new Date(from);
  priorTo.setDate(priorTo.getDate() - 1);
  const priorFrom = new Date(priorTo);
  priorFrom.setDate(priorFrom.getDate() - (days - 1));
  return {
    current: { fromDate: toYmd(from), toDate: toYmd(today) },
    prior: { fromDate: toYmd(priorFrom), toDate: toYmd(priorTo) },
  };
}

@Component({
  selector: 'app-clinical-dashboard-page',
  imports: [
    RouterLink,
    FormsModule,
    DecimalPipe,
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
  templateUrl: './clinical-dashboard.page.html',
  styleUrl: './clinical-dashboard.page.scss',
})
export class ClinicalDashboardPage implements OnInit {
  private readonly visitsApi = inject(PatientVisitsApiService);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly quickLinks = [
    {
      route: '/app/clinical/patient-registration',
      icon: 'pi pi-file-edit',
      title: 'Patient registration',
      desc: 'Register visits and services',
    },
    {
      route: '/app/clinical/doctor-checkup',
      icon: 'pi pi-heart',
      title: 'Doctor checkup',
      desc: 'OPD consultations',
    },
    {
      route: '/app/clinical/patients',
      icon: 'pi pi-users',
      title: 'Patients',
      desc: 'Patient directory',
    },
    {
      route: '/app/clinical/services',
      icon: 'pi pi-briefcase',
      title: 'Services',
      desc: 'Clinical service catalog',
    },
    {
      route: '/app/reports',
      icon: 'pi pi-chart-line',
      title: 'Reports',
      desc: 'Financial and operational reports',
    },
  ];

  range: RangeKey = '7d';
  readonly rangeMenu: MenuItem[] = (Object.keys(RANGE_LABELS) as RangeKey[]).map((key) => ({
    label: RANGE_LABELS[key],
    command: () => this.setRange(key),
  }));

  loading = true;
  errorMessage: string | null = null;
  stats: HmsStatCard[] = [];
  chartSeries: ModuleChartSeries[] = [];

  breakdown: Breakdown = 'service';
  search = '';
  serviceRows: ServiceSalesItem[] = [];
  dayRows: FinancialTrendPoint[] = [];
  private serviceNetTotal = 0;

  get rangeLabel(): string {
    return RANGE_LABELS[this.range];
  }

  get subtitle(): string {
    return `OPD overview for ${this.range === 'today' ? 'today' : 'the ' + this.rangeLabel.toLowerCase()}`;
  }

  get breakdownChips(): HmsFilterChip<Breakdown>[] {
    return [
      { label: 'By service', value: 'service', count: this.loading ? null : this.serviceRows.length },
      { label: 'By day', value: 'day', count: this.loading ? null : this.dayRows.length },
    ];
  }

  get filteredServices(): ServiceSalesItem[] {
    const q = this.search.trim().toLowerCase();
    if (!q) {
      return this.serviceRows;
    }
    return this.serviceRows.filter(
      (r) =>
        r.serviceName.toLowerCase().includes(q) || (r.serviceCode ?? '').toLowerCase().includes(q),
    );
  }

  get filteredDays(): FinancialTrendPoint[] {
    const q = this.search.trim().toLowerCase();
    if (!q) {
      return this.dayRows;
    }
    return this.dayRows.filter(
      (r) => r.date.includes(q) || this.dayLabel(r.date).toLowerCase().includes(q),
    );
  }

  get countText(): string {
    if (this.breakdown === 'service') {
      const n = this.filteredServices.length;
      return n === this.serviceRows.length
        ? `${n} service${n === 1 ? '' : 's'}`
        : `${n} of ${this.serviceRows.length} services`;
    }
    const n = this.filteredDays.length;
    return `${n} day${n === 1 ? '' : 's'}`;
  }

  ngOnInit(): void {
    this.load();
  }

  setRange(key: RangeKey): void {
    if (this.range === key) {
      return;
    }
    this.range = key;
    this.load();
  }

  setBreakdown(value: Breakdown): void {
    this.breakdown = value;
  }

  sharePct(row: ServiceSalesItem): number {
    return this.serviceNetTotal > 0 ? (row.netAmount / this.serviceNetTotal) * 100 : 0;
  }

  shareTone(row: ServiceSalesItem): 'warn' | 'ok' | 'muted' {
    const pct = this.sharePct(row);
    if (pct >= 25) {
      return 'warn';
    }
    return pct >= 5 ? 'ok' : 'muted';
  }

  shareLabel(row: ServiceSalesItem): string {
    const tone = this.shareTone(row);
    return tone === 'warn' ? 'High' : tone === 'ok' ? 'Normal' : 'Low';
  }

  dayLabel(ymd: string): string {
    const [y, m, d] = ymd.slice(0, 10).split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(undefined, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
  }

  private load(): void {
    const { current, prior } = rangesFor(this.range);
    this.loading = true;
    this.errorMessage = null;

    forkJoin({
      financial: this.visitsApi.getFinancialSummary({ ...current, consultancyType: 'OPD' }),
      priorFinancial: this.visitsApi.getFinancialSummary({ ...prior, consultancyType: 'OPD' }),
      todayLog: this.visitsApi.getRegisterLog({
        fromDate: current.toDate,
        toDate: current.toDate,
        consultancyType: 'OPD',
        pageSize: 1,
      }),
      services: this.visitsApi.getServiceSalesSummary(current),
    })
      .pipe(
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: ({ financial, priorFinancial, todayLog, services }) => {
          this.errorMessage = null;
          this.stats = this.buildStats(financial, priorFinancial, todayLog.totalCount);
          this.chartSeries = this.buildCharts(financial);
          this.serviceRows = [...(services.items ?? [])].sort((a, b) => b.netAmount - a.netAmount);
          this.serviceNetTotal = this.serviceRows.reduce((s, r) => s + (r.netAmount || 0), 0);
          this.dayRows = [...(financial.trend ?? [])].sort((a, b) => b.date.localeCompare(a.date));
        },
        error: () => {
          this.errorMessage = 'Could not load clinical dashboard.';
          this.stats = [];
          this.chartSeries = [];
          this.serviceRows = [];
          this.dayRows = [];
          this.serviceNetTotal = 0;
        },
      });
  }

  private deltaNote(current: number, prior: number, suffix: string): Pick<HmsStatCard, 'note' | 'tone'> {
    if (!prior) {
      return { note: current ? `No data ${suffix}` : null, tone: 'neutral' };
    }
    const pct = ((current - prior) / prior) * 100;
    const arrow = pct >= 0 ? '▲' : '▼';
    return {
      note: `${arrow} ${Math.abs(pct).toFixed(1)}% ${suffix}`,
      tone: pct >= 0 ? 'ok' : 'bad',
    };
  }

  private buildStats(
    summary: FinancialSummaryResponse,
    prior: FinancialSummaryResponse,
    visitsToday: number,
  ): HmsStatCard[] {
    const fmt = (n: number) => Math.round(n || 0).toLocaleString();
    const vs = this.range === 'today' ? 'vs yesterday' : 'vs prior period';
    return [
      {
        label: 'Visits',
        value: fmt(summary.visitCount),
        ...this.deltaNote(summary.visitCount, prior.visitCount, vs),
      },
      {
        label: 'Visits today',
        value: fmt(visitsToday),
        note: 'OPD registrations today',
        tone: 'neutral',
      },
      {
        label: 'Net revenue',
        value: fmt(summary.netAmount),
        ...this.deltaNote(summary.netAmount, prior.netAmount, vs),
      },
      {
        label: 'Outstanding',
        value: fmt(summary.outstandingAmount),
        note: summary.outstandingAmount > 0 ? 'Unpaid balance' : 'All collected',
        tone: summary.outstandingAmount > 0 ? 'warn' : 'ok',
      },
    ];
  }

  private buildCharts(summary: FinancialSummaryResponse): ModuleChartSeries[] {
    const trend = summary.trend ?? [];
    return [
      {
        label: `Net revenue (${this.rangeLabel.toLowerCase()})`,
        type: 'line',
        labels: trend.map((p) => formatTrendDayLabel(p.date)),
        values: trend.map((p) => p.netAmount),
      },
      {
        label: `Visits (${this.rangeLabel.toLowerCase()})`,
        type: 'bar',
        labels: trend.map((p) => formatTrendDayLabel(p.date)),
        values: trend.map((p) => p.visitCount),
      },
    ];
  }
}
