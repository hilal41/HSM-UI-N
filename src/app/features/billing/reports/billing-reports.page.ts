import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TooltipModule } from 'primeng/tooltip';
import { finalize } from 'rxjs';
import { BillingApiService } from '../../../core/api/billing-api.service';
import type { BillingDailyCollectionRow, BillingDayEndSummary } from '../../../core/models/api-contracts';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import {
  HmsFilterChipsComponent,
  type HmsFilterChip,
} from '../../../shared/components/hms-filter-chips/hms-filter-chips.component';
import { HmsStatCardsComponent, type HmsStatCard } from '../../../shared/components/hms-stat-cards/hms-stat-cards.component';
import { HmsTableLoadingBodyComponent } from '../../../shared/components/hms-table-loading-body/hms-table-loading-body.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';
import { apiErrorMessage } from '../../../shared/utils/crud-page.state';
import { downloadCsv } from '../../reports/csv-export.util';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { branchTodayYmd } from '../../../shared/utils/branch-calendar-date.util';
import { HmsMoneyPipe } from '../../../shared/pipes/hms-money.pipe';

type BillingReportView = 'cashier' | 'method';

interface MethodRow {
  method: string;
  amount: number;
  share: number;
}

@Component({
  selector: 'app-billing-reports-page',
  imports: [
    HmsMoneyPipe,
    DatePipe,
    DecimalPipe,
    FormsModule,
    SurfacePanelComponent,
    ButtonModule,
    InputTextModule,
    TableModule,
    TagModule,
    TooltipModule,
    HmsStatCardsComponent,
    HmsFilterChipsComponent,
    HmsCrudEmptyStateComponent,
    HmsTableLoadingBodyComponent,
  ],
  templateUrl: './billing-reports.page.html',
  styleUrl: './billing-reports.page.scss',
})
export class BillingReportsPage implements OnInit {
  private readonly api = inject(BillingApiService);
  private readonly session = inject(AuthSessionService);
  private readonly messages = inject(MessageService);
  private readonly cdr = inject(ChangeDetectorRef);

  private readonly money = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  loading = false;
  businessDate = branchTodayYmd(this.session.branchTimeZone());
  summary: BillingDayEndSummary | null = null;
  view: BillingReportView = 'cashier';
  search = '';

  readonly viewChips: HmsFilterChip<BillingReportView>[] = [
    { label: 'By cashier', value: 'cashier' },
    { label: 'By method', value: 'method' },
  ];

  get stats(): HmsStatCard[] {
    const s = this.summary;
    const f = (n: number | undefined) => (s ? this.money.format(n ?? 0) : '—');
    const pct = (n: number) => (s && s.totalCollected ? `${Math.round((n / s.totalCollected) * 100)}% of collected` : null);
    return [
      {
        label: 'Collected',
        value: f(s?.totalCollected),
        note: s ? this.collectedNote(s) : null,
        tone: 'ok',
      },
      { label: 'Cash', value: f(s?.totalCash), note: s ? pct(s.totalCash) : null, tone: 'ok' },
      { label: 'Card / online', value: f(s?.totalNonCash), note: s ? pct(s.totalNonCash) : null, tone: 'neutral' },
      {
        label: 'Outstanding',
        value: f(s?.outstandingBalance),
        note: s ? 'Unpaid invoice balance' : null,
        tone: s && s.outstandingBalance > 0 ? 'bad' : 'neutral',
      },
    ];
  }

  private collectedNote(s: BillingDayEndSummary): string {
    const drawers = s.collections.filter((r) => !this.isNoDrawer(r)).length;
    const loose = s.collections.filter((r) => this.isNoDrawer(r)).reduce((t, r) => t + r.totalCollected, 0);
    const base = `${drawers} drawer${drawers === 1 ? '' : 's'}`;
    return loose > 0 ? `${base} · ${this.money.format(loose)} outside drawers` : base;
  }

  get cashierRows(): BillingDailyCollectionRow[] {
    const rows = this.summary?.collections ?? [];
    const q = this.search.trim().toLowerCase();
    return q
      ? rows.filter((r) => r.cashierUserName.toLowerCase().includes(q) || r.sessionNo.toLowerCase().includes(q))
      : rows;
  }

  get methodRows(): MethodRow[] {
    const rows = this.summary?.collections ?? [];
    const sum = (k: 'cashCollected' | 'cardCollected' | 'bankCollected' | 'otherCollected') =>
      rows.reduce((t, r) => t + (r[k] || 0), 0);
    const list = [
      { method: 'Cash', amount: sum('cashCollected') },
      { method: 'Card', amount: sum('cardCollected') },
      { method: 'Bank transfer', amount: sum('bankCollected') },
      { method: 'Other', amount: sum('otherCollected') },
    ];
    const total = list.reduce((t, r) => t + r.amount, 0);
    const q = this.search.trim().toLowerCase();
    return list
      .map((r) => ({ ...r, share: total ? r.amount / total : 0 }))
      .filter((r) => !q || r.method.toLowerCase().includes(q));
  }

  get countText(): string {
    if (this.view === 'method') return `${this.methodRows.length} methods`;
    const n = this.cashierRows.length;
    return `${n} row${n === 1 ? '' : 's'}`;
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.api
      .getDayEnd(this.businessDate)
      .pipe(
        finalize(() => {
          this.loading = false;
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
            summary: 'Reports',
            detail: apiErrorMessage(err, 'Could not load day-end summary.'),
          });
        },
      });
  }

  sessionTypeLabel(type: string): string {
    if (type === 'Head') return 'Branch day';
    if (type === 'None') return 'No drawer';
    return 'Cashier drawer';
  }

  /** Takings recorded outside a drawer (e.g. at registration) — they are not part of any drawer count. */
  isNoDrawer(r: BillingDailyCollectionRow): boolean {
    return r.cashSessionId == null;
  }

  exportCsv(): void {
    if (!this.summary) return;
    if (this.view === 'method') {
      downloadCsv(
        `billing-by-method-${this.businessDate}`,
        ['Method', 'Amount', 'Share'],
        this.methodRows.map((r) => [r.method, r.amount.toFixed(2), `${Math.round(r.share * 100)}%`]),
      );
      return;
    }
    downloadCsv(
      `billing-by-cashier-${this.businessDate}`,
      ['Cashier', 'Session', 'Type', 'Cash', 'Card', 'Bank', 'Other', 'Total', 'Status'],
      this.cashierRows.map((r) => [
        r.cashierUserName,
        r.sessionNo,
        this.sessionTypeLabel(r.sessionType),
        r.cashCollected.toFixed(2),
        r.cardCollected.toFixed(2),
        r.bankCollected.toFixed(2),
        r.otherCollected.toFixed(2),
        r.totalCollected.toFixed(2),
        this.isNoDrawer(r) ? 'No drawer' : r.status,
      ]),
    );
  }

  printDayEnd(): void {
    window.print();
  }
}
