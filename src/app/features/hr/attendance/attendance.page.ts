import { ChangeDetectorRef, Component, HostListener, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TooltipModule } from 'primeng/tooltip';
import { catchError, finalize, of } from 'rxjs';
import { HrApiService } from '../../../core/api/hr-api.service';
import type {
  AttendanceEntryRequest,
  AttendanceLeaveType,
  AttendanceRegister,
  AttendanceRegisterRow,
  AttendanceStatus,
  AttendanceSummary,
  AttendanceSummaryRow,
} from '../../../core/models/api-contracts';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { HospitalFormatService } from '../../../core/services/hospital-format.service';
import { MenuPermissionService } from '../../../core/services/menu-permission.service';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import {
  HmsFilterChipsComponent,
  type HmsFilterChip,
} from '../../../shared/components/hms-filter-chips/hms-filter-chips.component';
import { HmsStatCardsComponent, type HmsStatCard } from '../../../shared/components/hms-stat-cards/hms-stat-cards.component';
import { HmsTableLoadingBodyComponent } from '../../../shared/components/hms-table-loading-body/hms-table-loading-body.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';
import { branchTodayYmd } from '../../../shared/utils/branch-calendar-date.util';
import { apiErrorMessage } from '../../../shared/utils/crud-page.state';
import { downloadCsv } from '../../reports/csv-export.util';

type AttendanceView = 'register' | 'summary';
type StatusFilter = 'all' | 'unmarked' | AttendanceStatus;
type Tone = 'ok' | 'warn' | 'bad' | 'info' | 'muted';

interface StatusOption {
  value: AttendanceStatus;
  label: string;
  tone: Tone;
}

/** Editable copy of a register row; compared with the loaded row to find unsaved changes. */
interface DraftRow {
  row: AttendanceRegisterRow;
  status: AttendanceStatus | null;
  leaveType: AttendanceLeaveType | null;
  checkIn: string;
  checkOut: string;
  remarks: string;
}

const STATUS_OPTIONS: StatusOption[] = [
  { value: 'Present', label: 'Present', tone: 'ok' },
  { value: 'Late', label: 'Late', tone: 'warn' },
  { value: 'HalfDay', label: 'Half day', tone: 'warn' },
  { value: 'Absent', label: 'Absent', tone: 'bad' },
  { value: 'Leave', label: 'Leave', tone: 'info' },
  { value: 'Off', label: 'Off', tone: 'muted' },
];

const ON_DUTY: ReadonlyArray<AttendanceStatus> = ['Present', 'Late', 'HalfDay'];

@Component({
  selector: 'app-hr-attendance-page',
  imports: [
    FormsModule,
    SurfacePanelComponent,
    HmsStatCardsComponent,
    HmsFilterChipsComponent,
    HmsCrudEmptyStateComponent,
    HmsTableLoadingBodyComponent,
    TableModule,
    ButtonModule,
    InputTextModule,
    SelectModule,
    TooltipModule,
  ],
  templateUrl: './attendance.page.html',
  styleUrl: './attendance.page.scss',
})
export class HrAttendancePage implements OnInit {
  private readonly api = inject(HrApiService);
  private readonly messages = inject(MessageService);
  private readonly confirm = inject(ConfirmationService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly session = inject(AuthSessionService);
  protected readonly formats = inject(HospitalFormatService);
  readonly menuPerms = inject(MenuPermissionService);

  readonly statusOptions = STATUS_OPTIONS;
  readonly leaveTypeOptions: { label: string; value: AttendanceLeaveType }[] = [
    { label: 'Casual', value: 'Casual' },
    { label: 'Sick', value: 'Sick' },
    { label: 'Annual', value: 'Annual' },
    { label: 'Unpaid', value: 'Unpaid' },
  ];

  view: AttendanceView = 'register';
  readonly viewChips: HmsFilterChip<AttendanceView>[] = [
    { label: 'Daily register', value: 'register' },
    { label: 'Summary', value: 'summary' },
  ];

  departmentId: number | null = null;
  departmentOptions: { label: string; value: number | null }[] = [{ label: 'All departments', value: null }];

  // ── register ──
  date = branchTodayYmd(this.session.branchTimeZone());
  register: AttendanceRegister | null = null;
  drafts: DraftRow[] = [];
  loading = false;
  saving = false;
  search = '';
  statusFilter: StatusFilter = 'all';

  // ── summary ──
  summaryFrom = branchTodayYmd(this.session.branchTimeZone()).slice(0, 8) + '01';
  summaryTo = branchTodayYmd(this.session.branchTimeZone());
  summary: AttendanceSummary | null = null;
  summaryLoading = false;
  summarySearch = '';

  get canMark(): boolean {
    return (
      !!this.register?.canMark &&
      this.menuPerms.can('hr.attendance', 'create') &&
      this.menuPerms.can('hr.attendance', 'edit')
    );
  }

  get isToday(): boolean {
    return !!this.register && this.date === this.register.today;
  }

  get dirtyRows(): DraftRow[] {
    return this.drafts.filter((d) => this.isDirty(d));
  }

  get dirtyCount(): number {
    return this.dirtyRows.length;
  }

  get stats(): HmsStatCard[] {
    const d = this.drafts;
    const total = d.length;
    const count = (pred: (x: DraftRow) => boolean) => d.filter(pred).length;
    const onDuty = count((x) => !!x.status && ON_DUTY.includes(x.status));
    const absent = count((x) => x.status === 'Absent');
    const leave = count((x) => x.status === 'Leave');
    const unmarked = count((x) => !x.status);
    const pct = onDuty + absent > 0 ? Math.round((onDuty / (onDuty + absent)) * 100) : null;
    const loaded = !!this.register;
    return [
      {
        label: 'On duty',
        value: loaded ? onDuty : '—',
        note: loaded ? `of ${total} staff${pct != null ? ` · ${pct}% attendance` : ''}` : null,
        tone: 'ok',
      },
      { label: 'Absent', value: loaded ? absent : '—', note: loaded ? 'Not at work' : null, tone: absent > 0 ? 'bad' : 'neutral' },
      { label: 'On leave', value: loaded ? leave : '—', note: loaded ? 'Casual · sick · annual · unpaid' : null, tone: 'neutral' },
      {
        label: 'Not marked',
        value: loaded ? unmarked : '—',
        note: loaded ? (unmarked > 0 ? 'Still to mark' : 'Register complete') : null,
        tone: unmarked > 0 ? 'warn' : 'ok',
      },
    ];
  }

  get statusChips(): HmsFilterChip<StatusFilter>[] {
    const n = (pred: (x: DraftRow) => boolean) => this.drafts.filter(pred).length;
    return [
      { label: 'All', value: 'all', count: this.drafts.length },
      { label: 'Not marked', value: 'unmarked', count: n((x) => !x.status) },
      ...STATUS_OPTIONS.map((o) => ({ label: o.label, value: o.value as StatusFilter, count: n((x) => x.status === o.value) })),
    ];
  }

  get visibleRows(): DraftRow[] {
    const q = this.search.trim().toLowerCase();
    return this.drafts.filter((d) => {
      if (this.statusFilter === 'unmarked' && d.status) return false;
      if (this.statusFilter !== 'all' && this.statusFilter !== 'unmarked' && d.status !== this.statusFilter) return false;
      if (!q) return true;
      const r = d.row;
      return [r.fullName, r.userName, r.jobTitle, r.hrDepartmentName].some((v) => v?.toLowerCase().includes(q));
    });
  }

  get countText(): string {
    const n = this.visibleRows.length;
    return n === this.drafts.length ? `${n} staff` : `${n} of ${this.drafts.length} staff`;
  }

  get summaryRows(): AttendanceSummaryRow[] {
    const rows = this.summary?.rows ?? [];
    const q = this.summarySearch.trim().toLowerCase();
    return q
      ? rows.filter((r) => [r.fullName, r.userName, r.jobTitle, r.hrDepartmentName].some((v) => v?.toLowerCase().includes(q)))
      : rows;
  }

  ngOnInit(): void {
    this.api
      .getDepartments(1, 100)
      .pipe(catchError(() => of([])))
      .subscribe((deps) => {
        this.departmentOptions = [
          { label: 'All departments', value: null },
          ...deps.map((d) => ({ label: d.name, value: d.id })),
        ];
        this.cdr.markForCheck();
      });
    this.loadRegister();
  }

  /** Warn before leaving the browser tab with unsaved marks. */
  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.dirtyCount > 0) event.preventDefault();
  }

  setView(view: AttendanceView): void {
    this.view = view;
    if (view === 'summary' && !this.summary) this.loadSummary();
  }

  // ── register: navigation ──

  shiftDay(days: number): void {
    const [y, m, d] = this.date.split('-').map(Number);
    const next = new Date(Date.UTC(y, m - 1, d + days));
    this.changeDate(next.toISOString().slice(0, 10));
  }

  goToday(): void {
    this.changeDate(branchTodayYmd(this.session.branchTimeZone()));
  }

  onDateInput(value: string): void {
    if (value) this.changeDate(value);
  }

  onDepartmentChange(value: number | null): void {
    const previous = this.departmentId;
    this.departmentId = value;
    this.guardUnsaved(
      () => {
        this.loadRegister();
        if (this.summary) this.loadSummary();
      },
      () => (this.departmentId = previous),
    );
  }

  private changeDate(ymd: string): void {
    if (ymd === this.date) return;
    const previous = this.date;
    this.date = ymd;
    this.guardUnsaved(
      () => this.loadRegister(),
      () => (this.date = previous),
    );
  }

  /** Runs `proceed` straight away, or after confirming that unsaved marks may be discarded. */
  private guardUnsaved(proceed: () => void, cancel: () => void): void {
    if (this.dirtyCount === 0) {
      proceed();
      return;
    }
    this.confirm.confirm({
      header: 'Discard unsaved attendance?',
      message: `You have <b>${this.dirtyCount}</b> unsaved change${this.dirtyCount === 1 ? '' : 's'} on this register.`,
      acceptLabel: 'Discard changes',
      rejectLabel: 'Keep editing',
      accept: proceed,
      reject: () => {
        cancel();
        this.cdr.markForCheck();
      },
    });
  }

  loadRegister(): void {
    this.loading = true;
    this.api
      .getAttendanceRegister(this.date, this.departmentId)
      .pipe(
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (reg) => this.applyRegister(reg),
        error: (err) => {
          this.register = null;
          this.drafts = [];
          this.messages.add({
            severity: 'error',
            summary: 'Attendance',
            detail: apiErrorMessage(err, 'Could not load the attendance register.'),
          });
        },
      });
  }

  private applyRegister(reg: AttendanceRegister): void {
    this.register = reg;
    this.date = reg.date;
    this.drafts = reg.rows.map((row) => ({
      row,
      status: row.status ?? null,
      leaveType: row.leaveType ?? null,
      checkIn: row.checkInTime ?? '',
      checkOut: row.checkOutTime ?? '',
      remarks: row.remarks ?? '',
    }));
    this.cdr.markForCheck();
  }

  // ── register: editing ──

  setStatus(d: DraftRow, status: AttendanceStatus): void {
    if (!this.canMark) return;
    // Clicking the selected status again clears the mark.
    d.status = d.status === status ? null : status;
    if (d.status === 'Leave') d.leaveType ??= 'Casual';
    else d.leaveType = null;
    if (!d.status || !ON_DUTY.includes(d.status)) {
      d.checkIn = '';
      d.checkOut = '';
    }
  }

  markAllPresent(): void {
    const targets = this.visibleRows.filter((d) => !d.status);
    targets.forEach((d) => this.setStatus(d, 'Present'));
    this.messages.add({
      severity: 'info',
      summary: 'Attendance',
      detail: targets.length
        ? `${targets.length} unmarked staff set to Present — review and save.`
        : 'Everyone in view is already marked.',
    });
  }

  resetChanges(): void {
    if (this.register) this.applyRegister(this.register);
  }

  isOnDuty(d: DraftRow): boolean {
    return !!d.status && ON_DUTY.includes(d.status);
  }

  isDirty(d: DraftRow): boolean {
    const r = d.row;
    return (
      (r.status ?? null) !== d.status ||
      (r.leaveType ?? null) !== d.leaveType ||
      (r.checkInTime ?? '') !== d.checkIn ||
      (r.checkOutTime ?? '') !== d.checkOut ||
      (r.remarks ?? '') !== d.remarks.trim()
    );
  }

  save(): void {
    const dirty = this.dirtyRows;
    if (dirty.length === 0 || !this.register) return;
    const entries: AttendanceEntryRequest[] = dirty.map((d) => ({
      staffProfileId: d.row.staffProfileId,
      status: d.status,
      leaveType: d.status === 'Leave' ? d.leaveType : null,
      checkInTime: this.isOnDuty(d) && d.checkIn ? d.checkIn : null,
      checkOutTime: this.isOnDuty(d) && d.checkOut ? d.checkOut : null,
      remarks: d.remarks.trim() || null,
    }));
    this.saving = true;
    this.api
      .saveAttendanceRegister({ date: this.date, entries, hrDepartmentId: this.departmentId })
      .pipe(
        finalize(() => {
          this.saving = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (reg) => {
          this.applyRegister(reg);
          this.summary = null;
          this.messages.add({
            severity: 'success',
            summary: 'Attendance saved',
            detail: `${entries.length} change${entries.length === 1 ? '' : 's'} for ${this.formats.formatDate(this.date)}.`,
          });
        },
        error: (err) =>
          this.messages.add({
            severity: 'error',
            summary: 'Attendance',
            detail: apiErrorMessage(err, 'Could not save attendance.'),
          }),
      });
  }

  // ── display helpers ──

  displayName(r: { fullName?: string | null; userName: string }): string {
    return r.fullName?.trim() || r.userName;
  }

  statusLabel(status: AttendanceStatus | null | undefined): string {
    return STATUS_OPTIONS.find((o) => o.value === status)?.label ?? 'Not marked';
  }

  statusTone(status: AttendanceStatus | null | undefined): Tone {
    return STATUS_OPTIONS.find((o) => o.value === status)?.tone ?? 'muted';
  }

  markedNote(d: DraftRow): string | null {
    const r = d.row;
    if (!r.attendanceId || !r.markedAt) return null;
    const by = r.markedByUserName ? ` by ${r.markedByUserName}` : '';
    return `Marked${by} · ${this.formats.formatDate(r.markedAt, 'datetime')}`;
  }

  // ── summary ──

  loadSummary(): void {
    this.summaryLoading = true;
    this.api
      .getAttendanceSummary(this.summaryFrom, this.summaryTo, this.departmentId)
      .pipe(
        finalize(() => {
          this.summaryLoading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: (s) => {
          this.summary = s;
          this.cdr.markForCheck();
        },
        error: (err) => {
          this.summary = null;
          this.messages.add({
            severity: 'error',
            summary: 'Attendance',
            detail: apiErrorMessage(err, 'Could not load the attendance summary.'),
          });
        },
      });
  }

  percentTone(p: number | null | undefined): Tone {
    if (p == null) return 'muted';
    if (p >= 90) return 'ok';
    if (p >= 75) return 'warn';
    return 'bad';
  }

  leaveBreakdown(r: AttendanceSummaryRow): string {
    const parts = [
      r.casualLeave && `Casual ${r.casualLeave}`,
      r.sickLeave && `Sick ${r.sickLeave}`,
      r.annualLeave && `Annual ${r.annualLeave}`,
      r.unpaidLeave && `Unpaid ${r.unpaidLeave}`,
    ].filter(Boolean);
    return parts.length ? parts.join(' · ') : 'No leave';
  }

  exportSummaryCsv(): void {
    if (!this.summary) return;
    downloadCsv(
      `attendance-${this.summary.fromDate}-to-${this.summary.toDate}`,
      ['Staff', 'Username', 'Designation', 'Department', 'Present', 'Late', 'Half day', 'Absent', 'Leave', 'Casual', 'Sick', 'Annual', 'Unpaid', 'Off', 'Not marked', 'Attendance %'],
      this.summaryRows.map((r) => [
        this.displayName(r),
        r.userName,
        r.jobTitle ?? '',
        r.hrDepartmentName ?? '',
        r.present,
        r.late,
        r.halfDay,
        r.absent,
        r.leave,
        r.casualLeave,
        r.sickLeave,
        r.annualLeave,
        r.unpaidLeave,
        r.off,
        r.notMarked,
        r.attendancePercent ?? '',
      ]),
    );
  }
}
