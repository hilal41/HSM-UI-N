import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import type { MenuItem } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { InputTextModule } from 'primeng/inputtext';
import { MenuModule } from 'primeng/menu';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { finalize } from 'rxjs';
import { PatientVisitsApiService } from '../../../core/api/patient-visits-api.service';
import type { PatientVisitRegisterLogItemResponse } from '../../../core/models/api-contracts';
import {
  HmsFilterChipsComponent,
  type HmsFilterChip,
} from '../../../shared/components/hms-filter-chips/hms-filter-chips.component';
import {
  HmsStatCardsComponent,
  type HmsStatCard,
} from '../../../shared/components/hms-stat-cards/hms-stat-cards.component';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import { HmsTableLoadingBodyComponent } from '../../../shared/components/hms-table-loading-body/hms-table-loading-body.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import {
  branchCalendarToday,
  parseApiInstant,
  resolveBranchTimeZone,
  toBranchYmd,
} from '../../../shared/utils/branch-calendar-date.util';
import { showCrudPaginator } from '../../../shared/utils/crud-page.state';

type CheckupStatusFilter = 'unchecked' | 'checked' | 'both';

interface CheckupStatusOption {
  label: string;
  value: CheckupStatusFilter;
}

@Component({
  selector: 'app-doctor-checkup-page',
  imports: [
    FormsModule,
    SurfacePanelComponent,
    HmsCrudEmptyStateComponent,
    HmsTableLoadingBodyComponent,
    HmsFilterChipsComponent,
    HmsStatCardsComponent,
    TableModule,
    MessageModule,
    ButtonModule,
    InputTextModule,
    MenuModule,
    DatePickerModule,
  ],
  templateUrl: './doctor-checkup.page.html',
  styleUrls: ['./doctor-checkup.page.scss'],
})
export class DoctorCheckupPage {
  private readonly visitsApi = inject(PatientVisitsApiService);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly session = inject(AuthSessionService);

  loading = false;
  errorMessage: string | null = null;
  searchTerm = '';
  checkupStatusFilter: CheckupStatusFilter = 'both';
  readonly checkupStatusOptions: CheckupStatusOption[] = [
    { label: 'All patients', value: 'both' },
    { label: 'Unchecked only', value: 'unchecked' },
    { label: 'Checked only', value: 'checked' },
  ];
  activeDateFilter: 'today' | 'yesterday' | 'range' = 'today';
  /** Custom range pickers + Apply live in the toolbar row; hidden until user opens them. */
  showDateRangeRow = false;
  fromDate: Date = this.calendarToday();
  toDate: Date = this.calendarToday();
  allOpdRows: PatientVisitRegisterLogItemResponse[] = [];
  rows: PatientVisitRegisterLogItemResponse[] = [];
  /** Timestamp of the last successful load (waiting times are relative to it). */
  loadedAt = Date.now();
  stats: HmsStatCard[] = [];
  statusChips: HmsFilterChip<CheckupStatusFilter>[] = [];

  readonly dateMenu: MenuItem[] = [
    { label: 'Today', icon: 'pi pi-calendar', command: () => this.applyToday() },
    { label: 'Yesterday', icon: 'pi pi-history', command: () => this.applyYesterday() },
    { label: 'Custom range…', icon: 'pi pi-calendar-plus', command: () => this.openDateRangeRow() },
  ];

  get dateFilterLabel(): string {
    if (this.activeDateFilter === 'today') return 'Today';
    if (this.activeDateFilter === 'yesterday') return 'Yesterday';
    const from = this.toYmd(this.fromDate);
    const to = this.toYmd(this.toDate);
    return from === to ? from : `${from} – ${to}`;
  }

  get countText(): string {
    const n = this.rows.length;
    return n === this.allOpdRows.length ? `Showing ${n}` : `Showing ${n} of ${this.allOpdRows.length}`;
  }

  setStatusFilter(value: CheckupStatusFilter): void {
    this.checkupStatusFilter = value;
    this.applySearch();
  }

  clearFilters(): void {
    this.searchTerm = '';
    this.checkupStatusFilter = 'both';
    if (this.activeDateFilter !== 'today') {
      this.applyToday();
      return;
    }
    this.applySearch();
  }

  /** Minutes since the visit was registered, relative to the last load. */
  waitingMinutes(row: PatientVisitRegisterLogItemResponse): number | null {
    const dt = parseApiInstant(row.visitDate);
    if (Number.isNaN(dt.getTime())) return null;
    return Math.max(0, Math.floor((this.loadedAt - dt.getTime()) / 60000));
  }

  formatWaiting(row: PatientVisitRegisterLogItemResponse): string {
    const m = this.waitingMinutes(row);
    return m == null ? '—' : this.formatMinutes(m);
  }

  private formatMinutes(m: number): string {
    if (m < 60) return `${m} min`;
    if (m < 24 * 60) return `${Math.floor(m / 60)} h ${m % 60} min`;
    const d = Math.floor(m / (24 * 60));
    return `${d} day${d === 1 ? '' : 's'}`;
  }

  private rebuildSummary(): void {
    const all = this.allOpdRows;
    const waiting = all.filter((r) => !r.hasCheckup);
    const done = all.length - waiting.length;
    const lab = all.filter((r) => r.hasLabOrder).length;
    const oldest = waiting.reduce<number | null>((max, r) => {
      const m = this.waitingMinutes(r);
      return m != null && (max == null || m > max) ? m : max;
    }, null);
    const period =
      this.activeDateFilter === 'today'
        ? 'today'
        : this.activeDateFilter === 'yesterday'
          ? 'yesterday'
          : 'in range';
    let waitingNote = 'Queue clear';
    if (waiting.length) {
      waitingNote =
        oldest != null && this.activeDateFilter === 'today'
          ? `Oldest ${this.formatMinutes(oldest)}`
          : 'Not yet checked';
    }
    this.stats = [
      {
        label: 'Waiting',
        value: waiting.length,
        note: waitingNote,
        tone: waiting.length ? 'warn' : 'ok',
      },
      {
        label: `Done ${period}`,
        value: done,
        note: all.length ? `${Math.round((done / all.length) * 100)}% of visits` : null,
        tone: 'ok',
      },
      {
        label: 'With lab orders',
        value: lab,
        note: lab ? 'Lab tests requested' : 'No lab orders',
        tone: 'neutral',
      },
      {
        label: 'OPD visits',
        value: all.length,
        note: `Registered ${period}`,
        tone: 'neutral',
      },
    ];
    this.statusChips = [
      { label: 'All', value: 'both', count: all.length },
      { label: 'Waiting', value: 'unchecked', count: waiting.length },
      { label: 'Done', value: 'checked', count: done },
    ];
  }

  get showPaginator(): boolean {
    return showCrudPaginator(this.rows.length, 20);
  }

  get hasActiveFilter(): boolean {
    return (
      this.searchTerm.trim().length > 0 ||
      this.activeDateFilter !== 'today' ||
      this.checkupStatusFilter !== 'both'
    );
  }

  constructor() {
    this.loadOpdPatients(this.fromDate, this.toDate);
  }

  loadOpdPatients(from: Date, to: Date): void {
    this.loading = true;
    this.errorMessage = null;
    this.visitsApi
      .getRegisterLog({
        page: 1,
        pageSize: 500,
        consultancyType: 'OPD',
        fromDate: this.toYmd(from),
        toDate: this.toYmd(to),
      })
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (res) => {
          this.allOpdRows = res.items;
          this.loadedAt = Date.now();
          this.rebuildSummary();
          this.applySearch();
        },
        error: () => {
          this.allOpdRows = [];
          this.rows = [];
          this.rebuildSummary();
          this.errorMessage = 'Unable to load OPD patient checkups.';
          this.cdr.markForCheck();
        },
      });
  }

  openDateRangeRow(): void {
    this.showDateRangeRow = true;
  }

  closeDateRangeRow(): void {
    this.showDateRangeRow = false;
  }

  applyToday(): void {
    const t = this.calendarToday();
    this.activeDateFilter = 'today';
    this.showDateRangeRow = false;
    this.fromDate = new Date(t);
    this.toDate = new Date(t);
    this.loadOpdPatients(this.fromDate, this.toDate);
  }

  applyYesterday(): void {
    const t = this.calendarToday();
    this.activeDateFilter = 'yesterday';
    this.showDateRangeRow = false;
    const y = new Date(t);
    y.setDate(y.getDate() - 1);
    this.fromDate = y;
    this.toDate = new Date(y);
    this.loadOpdPatients(this.fromDate, this.toDate);
  }

  applyRange(): void {
    if (!this.fromDate || !this.toDate) {
      return;
    }
    this.activeDateFilter = 'range';
    if (this.fromDate.getTime() <= this.toDate.getTime()) {
      this.loadOpdPatients(this.fromDate, this.toDate);
      return;
    }
    this.loadOpdPatients(this.toDate, this.fromDate);
  }

  applySearch(): void {
    const s = this.searchTerm.trim().toLowerCase();
    this.rows = this.allOpdRows.filter((x) => this.matchesCheckupStatus(x) && this.matchesSearch(x, s));
    this.cdr.markForCheck();
  }

  private matchesCheckupStatus(row: PatientVisitRegisterLogItemResponse): boolean {
    if (this.checkupStatusFilter === 'checked') return row.hasCheckup === true;
    if (this.checkupStatusFilter === 'unchecked') return row.hasCheckup !== true;
    return true;
  }

  private matchesSearch(row: PatientVisitRegisterLogItemResponse, search: string): boolean {
    if (!search) return true;
    const statusText = row.hasCheckup ? 'checked completed done' : 'unchecked pending';
    return (
      row.patientName.toLowerCase().includes(search) ||
      (row.phone || '').toLowerCase().includes(search) ||
      (row.gender || '').toLowerCase().includes(search) ||
      (row.doctorSummary || '').toLowerCase().includes(search) ||
      (row.serviceSummary1 || '').toLowerCase().includes(search) ||
      (row.serviceSummary2 || '').toLowerCase().includes(search) ||
      statusText.includes(search)
    );
  }

  /** e.g. `2 May 2026, 3:45 pm` (day without leading zero; 12h time when present). */
  formatVisitDate(iso: string): string {
    const dt = parseApiInstant(iso);
    if (Number.isNaN(dt.getTime())) {
      return iso;
    }
    const timeZone = this.branchTimeZone;
    const datePart = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(dt);
    const timePart = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(dt);
    return `${datePart}, ${timePart}`;
  }

  private get branchTimeZone(): string {
    return resolveBranchTimeZone(this.session.activeBranch()?.timeZoneId);
  }

  /** The branch's calendar today — the OPD queue works in the hospital's business day, not the browser's. */
  private calendarToday(): Date {
    return branchCalendarToday(this.branchTimeZone);
  }

  private toYmd(d: Date): string {
    return toBranchYmd(d, this.branchTimeZone);
  }

  openCheckupSession(row: PatientVisitRegisterLogItemResponse): void {
    void this.router.navigate(['/app/clinical/doctor-checkup/session', row.visitId]);
  }
}
