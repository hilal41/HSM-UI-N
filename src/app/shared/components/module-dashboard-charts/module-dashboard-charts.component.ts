import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ChartModule } from 'primeng/chart';
import { SkeletonModule } from 'primeng/skeleton';
import { HMS_COLORS } from '../../../core/theme/hms-colors';

export interface ModuleChartSeries {
  label: string;
  labels: string[];
  values: number[];
  type?: 'line' | 'bar' | 'doughnut';
  color?: string;
  description?: string;
  badge?: string;
  /** Soft area fill under a line series (home-dashboard style). */
  fill?: boolean;
  /**
   * Per-slice colours for a doughnut, in the same order as `values`. Use it when the slices mean
   * something — healthy / warning / loss — instead of just being different from one another.
   */
  colors?: string[];
}

@Component({
  selector: 'app-module-dashboard-charts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ChartModule, SkeletonModule],
  template: `
    <section class="dash-charts-section" [attr.aria-label]="ariaLabel()">
      @if (loading()) {
        <div class="dash-charts-grid__row">
          <article class="dash-panel dash-chart-card dash-chart-card--skeleton">
            <p-skeleton width="45%" height="0.75rem" borderRadius="6px" />
            <p-skeleton width="100%" height="14rem" borderRadius="12px" />
          </article>
          <article class="dash-panel dash-chart-card dash-chart-card--skeleton">
            <p-skeleton width="45%" height="0.75rem" borderRadius="6px" />
            <p-skeleton width="100%" height="14rem" borderRadius="12px" />
          </article>
        </div>
      } @else if (error()) {
        <div class="dash-panel dash-inline-error" role="alert">
          <i class="pi pi-exclamation-circle" aria-hidden="true"></i>
          <span>{{ error() }}</span>
        </div>
      } @else if (series().length) {
        <div class="dash-charts-grid__row">
          @for (s of series(); track s.label; let i = $index) {
            <article class="dash-panel dash-chart-card" [style.animation-delay]="i * 80 + 'ms'">
              <header class="dash-chart-card__head">
                <div>
                  <h3>{{ s.label }}</h3>
                  @if (s.description) {
                    <p class="dash-chart-card__desc">{{ s.description }}</p>
                  }
                </div>
                @if (s.badge) {
                  <span class="dash-chart-card__badge">{{ s.badge }}</span>
                }
              </header>
              <div class="dash-chart-card__canvas dash-chart-card__canvas--featured">
                <p-chart [type]="s.type ?? 'line'" [data]="chartData(s)" [options]="chartOptions(s)" />
              </div>
            </article>
          }
        </div>
      }
    </section>
  `,
  styleUrl: './module-dashboard-charts.component.scss',
})
export class ModuleDashboardChartsComponent {
  readonly loading = input(false);
  readonly error = input<string | null>(null);
  readonly series = input<ModuleChartSeries[]>([]);
  readonly ariaLabel = input('Analytics charts');

  readonly lineOptions = {
    responsive: true,
    maintainAspectRatio: false,
    layout: { padding: { top: 4, bottom: 0 } },
    interaction: { mode: 'index' as const, intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: HMS_COLORS.text,
        titleFont: { size: 12, weight: '600' as const },
        bodyFont: { size: 11 },
        padding: 12,
        cornerRadius: 10,
        displayColors: false,
      },
    },
    scales: {
      x: {
        grid: { display: false },
        border: { display: false },
        ticks: { color: HMS_COLORS.textSubtle, font: { size: 11, weight: '500' as const }, padding: 8 },
      },
      y: {
        beginAtZero: true,
        border: { display: false },
        grid: { color: 'rgba(148, 163, 184, 0.15)', drawTicks: false },
        ticks: { color: HMS_COLORS.textSubtle, font: { size: 11 }, precision: 0, padding: 10 },
      },
    },
  };

  readonly barOptions = {
    responsive: true,
    maintainAspectRatio: false,
    layout: { padding: { top: 4, bottom: 0 } },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: HMS_COLORS.text,
        padding: 10,
        cornerRadius: 8,
      },
    },
    scales: {
      x: {
        grid: { display: false },
        border: { display: false },
        ticks: { color: HMS_COLORS.textSubtle, font: { size: 11 }, padding: 8 },
      },
      y: {
        beginAtZero: true,
        border: { display: false },
        grid: { color: 'rgba(148, 163, 184, 0.15)', drawTicks: false },
        ticks: { color: HMS_COLORS.textSubtle, font: { size: 11 }, precision: 0, padding: 10 },
      },
    },
  };

  readonly doughnutOptions = {
    maintainAspectRatio: false,
    plugins: { legend: { position: 'bottom' as const } },
  };

  chartData(s: ModuleChartSeries) {
    const color = s.color ?? HMS_COLORS.chartPrimary;
    if (s.type === 'doughnut') {
      return {
        labels: s.labels,
        datasets: [
          {
            data: s.values,
            backgroundColor: s.colors ?? [
              HMS_COLORS.chartPrimary,
              HMS_COLORS.chartSecondary,
              HMS_COLORS.chartLab,
              HMS_COLORS.chartBilling,
            ],
            borderWidth: 0,
            hoverOffset: 6,
          },
        ],
      };
    }

    if (s.type === 'bar') {
      return {
        labels: s.labels,
        datasets: [
          {
            label: s.label,
            data: s.values,
            borderRadius: 8,
            borderSkipped: false,
            backgroundColor: color,
            hoverBackgroundColor: HMS_COLORS.primaryHover,
            maxBarThickness: 42,
          },
        ],
      };
    }

    const useFill = s.fill !== false;
    return {
      labels: s.labels,
      datasets: [
        {
          label: s.label,
          data: s.values,
          fill: useFill,
          tension: 0.42,
          borderWidth: 2.5,
          pointRadius: 5,
          pointHoverRadius: 7,
          borderColor: HMS_COLORS.primaryBright,
          backgroundColor: useFill
            ? (ctx: {
                chart: { ctx: CanvasRenderingContext2D; chartArea?: { top: number; bottom: number } };
              }) => {
                const { ctx: canvasCtx, chartArea } = ctx.chart;
                if (!chartArea) return 'rgba(37, 99, 235, 0.08)';
                const gradient = canvasCtx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
                gradient.addColorStop(0, 'rgba(37, 99, 235, 0.28)');
                gradient.addColorStop(1, 'rgba(37, 99, 235, 0.02)');
                return gradient;
              }
            : 'transparent',
          pointBackgroundColor: HMS_COLORS.primary,
          pointBorderColor: HMS_COLORS.surface,
          pointBorderWidth: 2,
        },
      ],
    };
  }

  chartOptions(s: ModuleChartSeries) {
    if (s.type === 'doughnut') return this.doughnutOptions;
    if (s.type === 'bar') return this.barOptions;
    return this.lineOptions;
  }
}
