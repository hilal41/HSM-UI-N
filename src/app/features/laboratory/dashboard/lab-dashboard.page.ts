import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { TableModule } from 'primeng/table';
import { finalize } from 'rxjs';
import { LabWorklistApiService } from '../../../core/api/lab-worklist-api.service';
import type { LabDailyVolumeRow, LabDashboard, LabStatusCount } from '../../../core/models/api-contracts';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import {
  HmsFilterChipsComponent,
  type HmsFilterChip,
} from '../../../shared/components/hms-filter-chips/hms-filter-chips.component';
import { HmsStatCardsComponent, type HmsStatCard } from '../../../shared/components/hms-stat-cards/hms-stat-cards.component';
import { HmsStatePanelComponent } from '../../../shared/components/hms-state-panel/hms-state-panel.component';
import { HmsTableLoadingBodyComponent } from '../../../shared/components/hms-table-loading-body/hms-table-loading-body.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';

type DashView = 'volume' | 'pending';

@Component({
  selector: 'app-lab-dashboard-page',
  imports: [
    FormsModule,
    RouterLink,
    ButtonModule,
    TableModule,
    SurfacePanelComponent,
    HmsStatCardsComponent,
    HmsFilterChipsComponent,
    HmsCrudEmptyStateComponent,
    HmsStatePanelComponent,
    HmsTableLoadingBodyComponent,
  ],
  templateUrl: './lab-dashboard.page.html',
  styleUrl: './lab-dashboard.page.scss',
})
export class LabDashboardPage implements OnInit {
  private readonly api = inject(LabWorklistApiService);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);

  loading = true;
  errorMessage: string | null = null;
  stats: HmsStatCard[] = [];
  volumeRows: LabDailyVolumeRow[] = [];
  pendingRows: LabStatusCount[] = [];
  private totalPending = 0;
  view: DashView = 'volume';

  get viewChips(): HmsFilterChip<DashView>[] {
    return [
      { label: 'Daily volume', value: 'volume' },
      { label: 'Pending by stage', value: 'pending', count: this.loading ? null : this.totalPending },
    ];
  }

  get countText(): string {
    if (this.view === 'volume') {
      const n = this.volumeRows.length;
      return `${n} day${n === 1 ? '' : 's'}`;
    }
    return `${this.totalPending} pending`;
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.errorMessage = null;
    this.api
      .getDashboard()
      .pipe(
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (data) => this.applyDashboard(data),
        error: () => {
          this.errorMessage = 'Laboratory figures could not be loaded. Check your connection and try again.';
        },
      });
  }

  releasedShare(row: LabDailyVolumeRow): number {
    return row.lineCount > 0 ? Math.round((row.releasedCount / row.lineCount) * 100) : 0;
  }

  pendingShare(count: number): number {
    return this.totalPending > 0 ? Math.round((count / this.totalPending) * 100) : 0;
  }

  /** "Thu 8 Oct" from a `yyyy-MM-dd` (or ISO) day key, parsed as a local calendar date. */
  dayLabel(value: string): string {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '');
    const d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(value);
    if (Number.isNaN(d.getTime())) return value;
    return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  }

  goToWorklist(): void {
    void this.router.navigate(['/app/laboratory/worklist']);
  }

  private applyDashboard(data: LabDashboard): void {
    const volume = [...(data.dailyVolume ?? [])].sort((a, b) => b.date.localeCompare(a.date));
    const pending = (data.pending.byStatus ?? []).filter((s) => s.count > 0);
    this.volumeRows = volume;
    this.pendingRows = pending;
    this.totalPending = data.pending.totalPending;

    const orders = volume.reduce((sum, r) => sum + r.orderCount, 0);
    const lines = volume.reduce((sum, r) => sum + r.lineCount, 0);
    const largestStage = [...pending].sort((a, b) => b.count - a.count)[0];
    const fin = data.financial;

    this.stats = [
      {
        label: 'Orders',
        value: orders.toLocaleString(),
        note: `${lines.toLocaleString()} tests · last 7 days`,
        tone: 'neutral',
      },
      {
        label: 'Pending',
        value: data.pending.totalPending.toLocaleString(),
        note: largestStage ? `${largestStage.count} ${largestStage.status}` : 'Queue clear',
        tone: data.pending.totalPending > 0 ? 'warn' : 'ok',
      },
      {
        label: 'Completed today',
        value: data.completedToday.toLocaleString(),
        note: 'Results released',
        tone: 'ok',
      },
      {
        label: 'Net revenue',
        value: Math.round(fin.netAmount).toLocaleString(),
        note: `${fin.visitCount.toLocaleString()} billed test visits`,
        tone: 'neutral',
      },
    ];
    this.cdr.markForCheck();
  }
}
