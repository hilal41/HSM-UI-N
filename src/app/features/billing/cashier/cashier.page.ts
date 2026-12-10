import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { finalize, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { BillingApiService } from '../../../core/api/billing-api.service';
import type {
  BillingCashSession,
  BillingDayEndSummary,
  BillingInvoice,
} from '../../../core/models/api-contracts';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import {
  HmsFilterChipsComponent,
  type HmsFilterChip,
} from '../../../shared/components/hms-filter-chips/hms-filter-chips.component';
import { HmsStatCardsComponent, type HmsStatCard } from '../../../shared/components/hms-stat-cards/hms-stat-cards.component';
import { HmsTableLoadingBodyComponent } from '../../../shared/components/hms-table-loading-body/hms-table-loading-body.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';
import { apiErrorMessage } from '../../../shared/utils/crud-page.state';
import { printInvoiceReceipt } from '../billing-receipt.util';
import { branchTodayYmd } from '../../../shared/utils/branch-calendar-date.util';
import { HmsDatePipe } from '../../../shared/pipes/hms-date.pipe';
import { HmsMoneyPipe } from '../../../shared/pipes/hms-money.pipe';
import { HospitalFormatService } from '../../../core/services/hospital-format.service';

type OpenInvoiceFilter = 'Issued' | 'PartiallyPaid';

@Component({
  selector: 'app-billing-cashier-page',
  imports: [
    HmsDatePipe,
    HmsMoneyPipe,
    FormsModule,
    RouterLink,
    SurfacePanelComponent,
    HmsCrudEmptyStateComponent,
    HmsFilterChipsComponent,
    HmsStatCardsComponent,
    HmsTableLoadingBodyComponent,
    ButtonModule,
    DialogModule,
    InputNumberModule,
    InputTextModule,
    MessageModule,
    SelectModule,
    TableModule,
    TagModule,
    TextareaModule,
  ],
  templateUrl: './cashier.page.html',
  styleUrl: './cashier.page.scss',
})
export class BillingCashierPage implements OnInit, OnDestroy {
  private readonly api = inject(BillingApiService);
  protected readonly formats = inject(HospitalFormatService);
  private readonly messages = inject(MessageService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly auth = inject(AuthSessionService);

  private readonly money = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  loading = false;
  saving = false;
  businessDate = branchTodayYmd(this.auth.branchTimeZone());
  sessions: BillingCashSession[] = [];
  head: BillingCashSession | null = null;
  mySub: BillingCashSession | null = null;
  dayEnd: BillingDayEndSummary | null = null;

  openHeadDialog = false;
  openSubDialog = false;
  closeSubDialog = false;
  closeHeadDialog = false;

  headOpeningFloat = 0;
  subOpeningFloat = 0;
  headDeclaredCash = 0;
  subDeclaredCash = 0;
  headOpenNotes = '';
  subOpenNotes = '';
  subCloseNotes = '';
  headCloseNotes = '';

  /* ---- Open invoices + Collect panel ---- */
  invoices: BillingInvoice[] = [];
  invoiceTotal = 0;
  invoicesLoading = false;
  invoiceFilter: OpenInvoiceFilter = 'Issued';
  invoiceSearch = '';
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  selected: BillingInvoice | null = null;
  payAmount = 0;
  payMethod = 'Cash';
  payTendered: number | null = null;
  payRef = '';
  payPrint = true;
  paying = false;

  readonly invoiceChips: HmsFilterChip<OpenInvoiceFilter>[] = [
    { label: 'Unpaid', value: 'Issued' },
    { label: 'Partial', value: 'PartiallyPaid' },
  ];

  readonly payMethods = [
    { label: 'Cash', value: 'Cash' },
    { label: 'Card', value: 'Card' },
    { label: 'Bank Transfer', value: 'BankTransfer' },
    { label: 'Other', value: 'Other' },
  ];

  ngOnInit(): void {
    this.reload();
    this.loadInvoices();
  }

  ngOnDestroy(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
  }

  get openSubCount(): number {
    return this.sessions.filter((s) => s.sessionType === 'Sub' && s.status === 'Open').length;
  }

  /** Plain-language instruction for the current drawer state. */
  get guideText(): string {
    if (!this.head) {
      return 'Start the day: open the branch day first. After that, each cashier opens their own drawer.';
    }
    if (!this.mySub) {
      return 'Branch day is open. Open your drawer before you accept any cash payment.';
    }
    return 'Your drawer is open. Collect on open invoices, then close your drawer when you finish.';
  }

  /** My drawer's row in the day-end collections (card / bank / other split). */
  private get myCollection() {
    if (!this.mySub || !this.dayEnd) return null;
    return this.dayEnd.collections.find((c) => c.sessionNo === this.mySub!.sessionNo) ?? null;
  }

  get stats(): HmsStatCard[] {
    const f = (n: number) => this.money.format(n || 0);
    if (this.mySub) {
      const s = this.mySub;
      const mine = this.myCollection;
      const nonCash = mine ? mine.cardCollected + mine.bankCollected + mine.otherCollected : null;
      return [
        { label: 'Opening float', value: f(s.openingFloat), note: s.sessionNo, tone: 'neutral' },
        { label: 'Cash collected', value: f(s.cashCollected), note: 'This drawer', tone: 'ok' },
        {
          label: 'Card / online',
          value: nonCash != null ? f(nonCash) : '—',
          note: nonCash != null ? 'Card, bank and other' : 'Day-end report unavailable',
          tone: nonCash != null ? 'ok' : 'neutral',
        },
        {
          label: 'Expected in drawer',
          value: f(s.openingFloat + s.cashCollected),
          note: 'Float + cash',
          tone: 'neutral',
        },
      ];
    }
    const h = this.head;
    return [
      {
        label: 'Branch day',
        value: h ? 'Open' : 'Not started',
        note: h ? h.sessionNo : 'Open the branch day first',
        tone: h ? 'ok' : 'warn',
      },
      { label: 'My drawer', value: 'Closed', note: h ? 'Open your drawer to collect' : '—', tone: 'warn' },
      { label: 'Open drawers', value: this.openSubCount, note: 'Cashiers on this branch', tone: 'neutral' },
      {
        label: 'Collected today',
        value: this.dayEnd ? f(this.dayEnd.totalCollected) : '—',
        note: this.dayEnd ? `Cash ${f(this.dayEnd.totalCash)}` : 'Day-end report unavailable',
        tone: this.dayEnd ? 'ok' : 'neutral',
      },
    ];
  }

  get invoiceCountText(): string {
    return `${this.invoiceTotal} open`;
  }

  get payChange(): number {
    if (this.payMethod !== 'Cash' || this.payTendered == null) return 0;
    return Math.max(0, this.payTendered - (this.payAmount || 0));
  }

  reload(): void {
    this.loading = true;
    this.api
      .getSessions(this.businessDate)
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (rows) => {
          this.sessions = rows;
          this.head = rows.find((s) => s.sessionType === 'Head' && s.status === 'Open') ?? null;
          this.cdr.markForCheck();
        },
        error: (err) =>
          this.messages.add({
            severity: 'error',
            summary: 'Cashier',
            detail: apiErrorMessage(err, 'Could not load sessions.'),
          }),
      });

    this.api
      .getMyOpenSub()
      .pipe(catchError(() => of(null)))
      .subscribe({
        next: (s) => {
          this.mySub = s;
          if (s) this.subDeclaredCash = s.openingFloat + s.cashCollected;
          this.cdr.markForCheck();
        },
      });

    this.api
      .getDayEnd(this.businessDate)
      .pipe(catchError(() => of(null)))
      .subscribe((d) => {
        this.dayEnd = d;
        this.cdr.markForCheck();
      });
  }

  loadInvoices(): void {
    this.invoicesLoading = true;
    this.api
      .getInvoices({
        page: 1,
        pageSize: 50,
        status: this.invoiceFilter,
        search: this.invoiceSearch.trim() || undefined,
      })
      .pipe(finalize(() => (this.invoicesLoading = false)))
      .subscribe({
        next: (res) => {
          this.invoices = res.items;
          this.invoiceTotal = res.totalCount;
          if (this.selected) {
            const again = res.items.find((i) => i.id === this.selected!.id);
            if (again) this.select(again);
            else this.selected = null;
          }
          this.cdr.markForCheck();
        },
        error: (err) =>
          this.messages.add({
            severity: 'error',
            summary: 'Invoices',
            detail: apiErrorMessage(err, 'Could not load open invoices.'),
          }),
      });
  }

  setInvoiceFilter(value: OpenInvoiceFilter): void {
    this.invoiceFilter = value;
    this.loadInvoices();
  }

  onInvoiceSearch(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.loadInvoices(), 350);
  }

  select(inv: BillingInvoice): void {
    const changed = this.selected?.id !== inv.id;
    this.selected = inv;
    if (changed) {
      this.payAmount = inv.balanceAmount;
      this.payMethod = 'Cash';
      this.payTendered = null;
      this.payRef = '';
      this.payPrint = true;
    }
  }

  recordPayment(): void {
    const inv = this.selected;
    if (!inv) return;
    if (!this.payAmount || this.payAmount <= 0) {
      this.messages.add({ severity: 'warn', summary: 'Validation', detail: 'Enter an amount to collect.' });
      return;
    }
    const tendered = this.payMethod === 'Cash' ? this.payTendered : null;
    if (tendered != null && tendered > 0 && tendered < this.payAmount) {
      this.messages.add({ severity: 'warn', summary: 'Validation', detail: 'Tendered cash is less than the amount.' });
      return;
    }
    const change = this.payChange;
    const printAfter = this.payPrint;
    this.paying = true;
    this.api
      .recordPayment({
        invoiceId: inv.id,
        method: this.payMethod,
        amount: this.payAmount,
        referenceNo: this.payMethod === 'Cash' ? null : this.payRef.trim() || null,
        notes: null,
      })
      .pipe(finalize(() => (this.paying = false)))
      .subscribe({
        next: (p) => {
          this.messages.add({ severity: 'success', summary: 'Payment', detail: `${p.paymentNo} recorded on ${inv.invoiceNo}.` });
          if (printAfter) {
            this.api.getInvoice(inv.id).subscribe({
              next: (full) => this.print(full, tendered, change),
            });
          }
          this.selected = null;
          this.loadInvoices();
          this.reload();
        },
        error: (err) =>
          this.messages.add({
            severity: 'error',
            summary: 'Payment',
            detail: apiErrorMessage(err, 'Could not record payment.'),
          }),
      });
  }

  private print(inv: BillingInvoice, tendered: number | null, change: number | null): void {
    const user = this.auth.user();
    const cashier = user ? [user.firstName, user.lastName].filter(Boolean).join(' ') || user.userName : null;
    const ok = printInvoiceReceipt(inv, {
      branchName: this.auth.activeBranch()?.name ?? null,
      currency: this.formats.currencySymbol(),
      dateText: this.formats.formatDate(inv.invoiceDate, 'datetime'),
      cashierName: cashier,
      tendered,
      change,
    });
    if (!ok) {
      this.messages.add({ severity: 'warn', summary: 'Print', detail: 'Allow pop-ups to print the receipt.' });
    }
  }

  sessionTypeLabel(type: string): string {
    return type === 'Head' ? 'Branch day' : 'Cashier drawer';
  }

  statusLabel(status: string): string {
    if (status === 'PartiallyPaid') return 'Partial';
    if (status === 'Issued') return 'Unpaid';
    return status;
  }

  showOpenHeadDialog(): void {
    this.headOpeningFloat = 0;
    this.headOpenNotes = '';
    this.openHeadDialog = true;
  }

  showOpenSubDialog(): void {
    this.subOpeningFloat = 0;
    this.subOpenNotes = '';
    this.openSubDialog = true;
  }

  showCloseSubDialog(): void {
    if (!this.mySub) return;
    this.subDeclaredCash = this.mySub.openingFloat + this.mySub.cashCollected;
    this.subCloseNotes = '';
    this.closeSubDialog = true;
  }

  showCloseHeadDialog(): void {
    if (!this.head) return;
    if (this.head.openChildCount > 0) {
      this.messages.add({
        severity: 'warn',
        summary: 'Not ready',
        detail: `${this.head.openChildCount} drawer(s) still open. Every cashier must close first.`,
      });
      return;
    }
    this.headDeclaredCash = 0;
    this.headCloseNotes = '';
    this.closeHeadDialog = true;
  }

  openHead(): void {
    this.saving = true;
    this.api
      .openHead({
        openingFloat: this.headOpeningFloat,
        businessDate: this.businessDate,
        notes: this.headOpenNotes.trim() || null,
      })
      .pipe(finalize(() => (this.saving = false)))
      .subscribe({
        next: () => {
          this.openHeadDialog = false;
          this.messages.add({ severity: 'success', summary: 'Cashier', detail: 'Branch day opened.' });
          this.reload();
        },
        error: (err) =>
          this.messages.add({
            severity: 'error',
            summary: 'Cashier',
            detail: apiErrorMessage(err, 'Could not open head session.'),
          }),
      });
  }

  openSub(): void {
    this.saving = true;
    this.api
      .openSub({
        openingFloat: this.subOpeningFloat,
        businessDate: this.businessDate,
        notes: this.subOpenNotes.trim() || null,
      })
      .pipe(finalize(() => (this.saving = false)))
      .subscribe({
        next: () => {
          this.openSubDialog = false;
          this.messages.add({ severity: 'success', summary: 'Cashier', detail: 'Drawer opened.' });
          this.reload();
        },
        error: (err) =>
          this.messages.add({
            severity: 'error',
            summary: 'Cashier',
            detail: apiErrorMessage(err, 'Could not open sub session.'),
          }),
      });
  }

  closeSub(): void {
    if (!this.mySub) return;
    this.saving = true;
    this.api
      .closeSub(this.mySub.id, {
        declaredCash: this.subDeclaredCash,
        notes: this.subCloseNotes.trim() || null,
      })
      .pipe(finalize(() => (this.saving = false)))
      .subscribe({
        next: () => {
          this.closeSubDialog = false;
          this.messages.add({ severity: 'success', summary: 'Cashier', detail: 'Drawer closed and remitted to the branch day.' });
          this.reload();
        },
        error: (err) =>
          this.messages.add({
            severity: 'error',
            summary: 'Cashier',
            detail: apiErrorMessage(err, 'Could not close sub session.'),
          }),
      });
  }

  closeHead(): void {
    if (!this.head) return;
    this.saving = true;
    this.api
      .closeHead(this.head.id, {
        declaredCash: this.headDeclaredCash,
        notes: this.headCloseNotes.trim() || null,
      })
      .pipe(finalize(() => (this.saving = false)))
      .subscribe({
        next: () => {
          this.closeHeadDialog = false;
          this.messages.add({ severity: 'success', summary: 'Cashier', detail: 'Branch day closed.' });
          this.reload();
        },
        error: (err) =>
          this.messages.add({
            severity: 'error',
            summary: 'Cashier',
            detail: apiErrorMessage(err, 'Could not close head session.'),
          }),
      });
  }

  /** Close-drawer variance preview (declared − expected). */
  get subVariance(): number {
    if (!this.mySub) return 0;
    const expected = this.mySub.openingFloat + this.mySub.cashCollected;
    return (this.subDeclaredCash || 0) - expected;
  }
}
