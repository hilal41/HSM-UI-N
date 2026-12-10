import { NgClass } from '@angular/common';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { InputTextModule } from 'primeng/inputtext';
import { TableModule } from 'primeng/table';
import { finalize } from 'rxjs';
import { LabWorklistApiService } from '../../../core/api/lab-worklist-api.service';
import type {
  LabCompletedReportRow,
  LabDailyVolumeRow,
  LabPendingSummary,
  LabStatusCount,
} from '../../../core/models/api-contracts';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import {
  HmsFilterChipsComponent,
  type HmsFilterChip,
} from '../../../shared/components/hms-filter-chips/hms-filter-chips.component';
import { HmsStatCardsComponent, type HmsStatCard } from '../../../shared/components/hms-stat-cards/hms-stat-cards.component';
import { HmsTableLoadingBodyComponent } from '../../../shared/components/hms-table-loading-body/hms-table-loading-body.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import {
  resolveBranchTimeZone,
  toBranchYmd,
  ymdToLocalDate,
} from '../../../shared/utils/branch-calendar-date.util';
import { HmsDatePipe } from '../../../shared/pipes/hms-date.pipe';

type ReportTab = 'pending' | 'completed' | 'volume';

@Component({
  selector: 'app-lab-reports-page',
  imports: [
    HmsDatePipe,
    NgClass,
    FormsModule,
    RouterLink,
    SurfacePanelComponent,
    TableModule,
    ButtonModule,
    DatePickerModule,
    InputTextModule,
    HmsStatCardsComponent,
    HmsFilterChipsComponent,
    HmsCrudEmptyStateComponent,
    HmsTableLoadingBodyComponent,
  ],
  templateUrl: './lab-reports.page.html',
  styleUrl: './lab-reports.page.scss',
})
export class LabReportsPage implements OnInit {
  private readonly api = inject(LabWorklistApiService);
  private readonly messages = inject(MessageService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly session = inject(AuthSessionService);
  private readonly router = inject(Router);

  tab: ReportTab = 'pending';
  pending: LabPendingSummary = { totalPending: 0, byStatus: [] };
  completed: LabCompletedReportRow[] = [];
  volume: LabDailyVolumeRow[] = [];
  search = '';

  loadingPending = false;
  loadingCompleted = false;
  loadingVolume = false;
  private loadedOnce = { pending: false, completed: false, volume: false };

  fromDate = ymdToLocalDate(
    toBranchYmd(new Date(Date.now() - 7 * 86400000), this.branchTimeZone),
  );
  toDate = ymdToLocalDate(toBranchYmd(new Date(), this.branchTimeZone));

  private get branchTimeZone(): string {
    return resolveBranchTimeZone(this.session.activeBranch()?.timeZoneId);
  }

  private get from(): string {
    return toBranchYmd(this.fromDate, this.branchTimeZone);
  }

  private get to(): string {
    return toBranchYmd(this.toDate, this.branchTimeZone);
  }

  ngOnInit(): void {
    this.loadAll();
  }

  get pendingRows(): LabStatusCount[] {
    return (this.pending.byStatus ?? []).filter((s) => s.count > 0);
  }

  get filteredCompleted(): LabCompletedReportRow[] {
    const q = this.search.trim().toLowerCase();
    if (!q) return this.completed;
    return this.completed.filter(
      (r) =>
        r.orderNumber.toLowerCase().includes(q) ||
        r.patientName.toLowerCase().includes(q) ||
        (r.patientNumber ?? '').toLowerCase().includes(q) ||
        r.testName.toLowerCase().includes(q),
    );
  }

  get tabChips(): HmsFilterChip<ReportTab>[] {
    return [
      { label: 'Pending', value: 'pending', count: this.loadedOnce.pending ? this.pending.totalPending : null },
      { label: 'Completed', value: 'completed', count: this.loadedOnce.completed ? this.completed.length : null },
      { label: 'Daily volume', value: 'volume' },
    ];
  }

  get countText(): string {
    if (this.tab === 'pending') return `${this.pending.totalPending} pending`;
    if (this.tab === 'completed') {
      const n = this.filteredCompleted.length;
      return n === this.completed.length ? `${n} released` : `${n} of ${this.completed.length} released`;
    }
    const n = this.volume.length;
    return `${n} day${n === 1 ? '' : 's'}`;
  }

  get statsLoading(): boolean {
    return !(this.loadedOnce.pending && this.loadedOnce.completed && this.loadedOnce.volume);
  }

  get stats(): HmsStatCard[] {
    const orders = this.volume.reduce((s, r) => s + r.orderCount, 0);
    const lines = this.volume.reduce((s, r) => s + r.lineCount, 0);
    const released = this.volume.reduce((s, r) => s + r.releasedCount, 0);
    const largest = [...this.pendingRows].sort((a, b) => b.count - a.count)[0];
    return [
      {
        label: 'Completed',
        value: this.completed.length.toLocaleString(),
        note: 'Results released in period',
        tone: 'ok',
      },
      {
        label: 'Pending',
        value: this.pending.totalPending.toLocaleString(),
        note: largest ? `${largest.count} ${largest.status}` : 'Queue clear',
        tone: this.pending.totalPending > 0 ? 'warn' : 'ok',
      },
      {
        label: 'Orders',
        value: orders.toLocaleString(),
        note: `${lines.toLocaleString()} tests in period`,
        tone: 'neutral',
      },
      {
        label: 'Release rate',
        value: lines > 0 ? `${this.share(released, lines)}%` : '—',
        note: `${released.toLocaleString()} of ${lines.toLocaleString()} tests released`,
        tone: 'neutral',
      },
    ];
  }

  share(part: number, whole: number): number {
    return whole > 0 ? Math.round((part / whole) * 100) : 0;
  }

  stagePill(status: string): string {
    if (status === 'Verified') return 'hms-pill--info';
    if (status === 'ResultEntered' || status === 'InProgress') return 'hms-pill--warn';
    if (status === 'Collected') return 'hms-pill--lab';
    return 'hms-pill--muted';
  }

  selectTab(tab: ReportTab): void {
    this.tab = tab;
  }

  goToWorklist(): void {
    void this.router.navigate(['/app/laboratory/worklist']);
  }

  onRangeChange(): void {
    this.loadCompleted();
    this.loadVolume();
  }

  loadAll(): void {
    this.loadPending();
    this.loadCompleted();
    this.loadVolume();
  }

  loadPending(): void {
    this.loadingPending = true;
    this.api
      .getPendingSummary()
      .pipe(finalize(() => (this.loadingPending = false)))
      .subscribe({
        next: (res) => {
          this.pending = res;
          this.loadedOnce.pending = true;
          this.cdr.markForCheck();
        },
        error: () =>
          this.messages.add({ severity: 'error', summary: 'Reports', detail: 'Pending report failed.' }),
      });
  }

  loadCompleted(): void {
    this.loadingCompleted = true;
    this.api
      .getCompletedReport(this.from, this.to)
      .pipe(finalize(() => (this.loadingCompleted = false)))
      .subscribe({
        next: (rows) => {
          this.completed = rows;
          this.loadedOnce.completed = true;
          this.cdr.markForCheck();
        },
        error: () =>
          this.messages.add({ severity: 'error', summary: 'Reports', detail: 'Completed report failed.' }),
      });
  }

  loadVolume(): void {
    this.loadingVolume = true;
    this.api
      .getDailyVolume(this.from, this.to)
      .pipe(finalize(() => (this.loadingVolume = false)))
      .subscribe({
        next: (rows) => {
          this.volume = [...rows].sort((a, b) => b.date.localeCompare(a.date));
          this.loadedOnce.volume = true;
          this.cdr.markForCheck();
        },
        error: () =>
          this.messages.add({ severity: 'error', summary: 'Reports', detail: 'Daily volume report failed.' }),
      });
  }
}
