import { DecimalPipe } from '@angular/common';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { catchError, finalize, of } from 'rxjs';
import { PharmacyApiService } from '../../../core/api/pharmacy-api.service';
import type { BillingCashSession, PhrmyCounterSummary } from '../../../core/models/api-contracts';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import { HmsStatCardsComponent, type HmsStatCard } from '../../../shared/components/hms-stat-cards/hms-stat-cards.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';
import { HmsDatePipe } from '../../../shared/pipes/hms-date.pipe';
import { branchTodayYmd } from '../../../shared/utils/branch-calendar-date.util';

/**
 * The counter's shift control and Z-report.
 *
 * The drawer is the platform's cash session — the same one billing uses — so a hospital that runs
 * both does not reconcile the same cash twice, and a standalone shop still gets open-shift /
 * close-shift under its own pharmacy permission.
 */
@Component({
  selector: 'app-pharmacy-counter-page',
  imports: [
    DecimalPipe,
    FormsModule,
    SurfacePanelComponent,
    HmsCrudEmptyStateComponent,
    HmsStatCardsComponent,
    HmsDatePipe,
    TableModule,
    ButtonModule,
    DialogModule,
    InputTextModule,
    InputNumberModule,
    TagModule,
  ],
  templateUrl: './counter.page.html',
  styleUrl: './counter.page.scss',
})
export class PharmacyCounterPage implements OnInit {
  private readonly api = inject(PharmacyApiService);
  private readonly session = inject(AuthSessionService);
  private readonly messages = inject(MessageService);
  private readonly cdr = inject(ChangeDetectorRef);

  businessDate = branchTodayYmd(this.session.branchTimeZone());
  loading = false;
  working = false;

  day: BillingCashSession | null = null;
  myShift: BillingCashSession | null = null;
  sessions: BillingCashSession[] = [];
  summary: PhrmyCounterSummary | null = null;
  /** Which drawer the Z-report is showing; null means the whole branch day. */
  summaryFor: number | null = null;

  openDialog: 'day' | 'shift' | null = null;
  openingFloat = 0;
  openNote = '';

  closeDialog: 'day' | 'shift' | null = null;
  closeTarget: BillingCashSession | null = null;
  declaredCash: number | null = null;
  closeNote = '';

  get shifts(): BillingCashSession[] {
    return this.sessions.filter((s) => s.sessionType === 'Sub');
  }

  get canOpenShift(): boolean {
    return !!this.day && this.day.status === 'Open' && !this.myShift;
  }

  get closeVariance(): number {
    if (!this.closeTarget) return 0;
    const expected =
      this.closeDialog === 'shift' && this.summary && this.summaryFor === this.closeTarget.id
        ? this.summary.expectedCash
        : this.closeTarget.expectedCash;
    return Math.round(((this.declaredCash ?? 0) - expected) * 100) / 100;
  }

  get closeExpected(): number {
    if (!this.closeTarget) return 0;
    return this.closeDialog === 'shift' && this.summary && this.summaryFor === this.closeTarget.id
      ? this.summary.expectedCash
      : this.closeTarget.expectedCash;
  }

  get stats(): HmsStatCard[] {
    const s = this.summary;
    return [
      {
        label: 'Sales',
        value: s ? s.saleCount : 0,
        note: s ? `${s.netSales.toFixed(2)} net` : '—',
        tone: 'neutral',
      },
      {
        label: 'Cash expected',
        value: s ? s.expectedCash.toFixed(2) : '0.00',
        note: 'in the drawer now',
        tone: 'ok',
      },
      {
        label: 'On khata',
        value: s ? s.creditGiven.toFixed(2) : '0.00',
        note: s && s.customerReceipts > 0 ? `${s.customerReceipts.toFixed(2)} old khata received` : 'given on credit',
        tone: s && s.creditGiven > 0 ? 'warn' : 'neutral',
      },
      {
        label: 'Refunds',
        value: s ? s.refunds.toFixed(2) : '0.00',
        note: s ? `${s.discount.toFixed(2)} discount given` : '—',
        tone: s && s.refunds > 0 ? 'warn' : 'neutral',
      },
    ];
  }

  ngOnInit(): void {
    this.reload();
  }

  reload(): void {
    this.loading = true;
    this.api
      .getCounterDay(this.businessDate)
      .pipe(catchError(() => of(null)))
      .subscribe((day) => {
        this.day = day;
        this.cdr.markForCheck();
      });
    this.api
      .getMyShift()
      .pipe(catchError(() => of(null)))
      .subscribe((shift) => {
        this.myShift = shift;
        // Default the Z-report to the cashier's own drawer, which is what they close.
        this.loadSummary(shift?.id ?? null);
        this.cdr.markForCheck();
      });
    this.api
      .getCounterSessions(this.businessDate)
      .pipe(
        catchError(() => of([] as BillingCashSession[])),
        finalize(() => (this.loading = false)),
      )
      .subscribe((rows) => {
        this.sessions = rows;
        this.cdr.markForCheck();
      });
  }

  loadSummary(cashSessionId: number | null): void {
    this.summaryFor = cashSessionId;
    this.api
      .getCounterSummary({
        cashSessionId: cashSessionId ?? undefined,
        businessDate: cashSessionId ? undefined : this.businessDate,
      })
      .pipe(catchError(() => of(null)))
      .subscribe((res) => {
        this.summary = res;
        this.cdr.markForCheck();
      });
  }

  askOpen(which: 'day' | 'shift'): void {
    this.openDialog = which;
    this.openingFloat = 0;
    this.openNote = '';
  }

  open(): void {
    const which = this.openDialog;
    if (!which) return;
    this.working = true;
    const body = {
      openingFloat: this.openingFloat || 0,
      businessDate: which === 'day' ? this.businessDate : null,
      notes: this.openNote.trim() || null,
    };
    const req$ = which === 'day' ? this.api.openCounterDay(body) : this.api.openCounterShift(body);
    req$.pipe(finalize(() => (this.working = false))).subscribe({
      next: () => {
        this.openDialog = null;
        this.messages.add({
          severity: 'success',
          summary: which === 'day' ? 'Day opened' : 'Shift opened',
          detail: which === 'day' ? 'The shop is open for business.' : 'Your drawer is open.',
        });
        this.reload();
      },
      error: (err) =>
        this.messages.add({
          severity: 'error',
          summary: 'Counter',
          detail: err?.error?.message ?? 'Could not open.',
        }),
    });
  }

  askClose(which: 'day' | 'shift', target: BillingCashSession): void {
    this.closeDialog = which;
    this.closeTarget = target;
    this.declaredCash = null;
    this.closeNote = '';
    if (which === 'shift') this.loadSummary(target.id);
  }

  close(): void {
    const which = this.closeDialog;
    const target = this.closeTarget;
    if (!which || !target || this.declaredCash == null) return;
    this.working = true;
    const body = { declaredCash: this.declaredCash, notes: this.closeNote.trim() || null };
    const req$ =
      which === 'day' ? this.api.closeCounterDay(target.id, body) : this.api.closeCounterShift(target.id, body);
    req$.pipe(finalize(() => (this.working = false))).subscribe({
      next: (closed) => {
        this.closeDialog = null;
        this.messages.add({
          severity: closed.variance === 0 ? 'success' : 'warn',
          summary: which === 'day' ? 'Day closed' : 'Shift closed',
          detail:
            closed.variance === 0
              ? 'Cash matches exactly.'
              : `${closed.variance > 0 ? 'Over' : 'Short'} by ${Math.abs(closed.variance).toFixed(2)}.`,
        });
        this.reload();
      },
      error: (err) =>
        this.messages.add({
          severity: 'error',
          summary: 'Counter',
          detail: err?.error?.message ?? 'Could not close.',
        }),
    });
  }

  statusSeverity(status: string | null | undefined): 'success' | 'secondary' {
    return (status ?? '').toLowerCase() === 'open' ? 'success' : 'secondary';
  }

  methodLabel(method: string): string {
    return method === 'BankTransfer' ? 'Bank transfer' : method;
  }

  /** Printable Z-report, so the owner can keep the day's paper slip. */
  printSummary(): void {
    window.print();
  }
}
