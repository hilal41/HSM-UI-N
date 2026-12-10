import { ChangeDetectorRef, Component, inject, OnDestroy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { finalize, Observable } from 'rxjs';
import { BillingApiService } from '../../../core/api/billing-api.service';
import type { BillingInvoice, BillingPayment } from '../../../core/models/api-contracts';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import {
  HmsFilterChipsComponent,
  type HmsFilterChip,
} from '../../../shared/components/hms-filter-chips/hms-filter-chips.component';
import { HmsTableLoadingBodyComponent } from '../../../shared/components/hms-table-loading-body/hms-table-loading-body.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';
import { apiErrorMessage, normalizeLazyPage, showCrudPaginator } from '../../../shared/utils/crud-page.state';
import { printInvoiceReceipt } from '../billing-receipt.util';
import { HmsDatePipe } from '../../../shared/pipes/hms-date.pipe';
import { HmsMoneyPipe } from '../../../shared/pipes/hms-money.pipe';
import { HospitalFormatService } from '../../../core/services/hospital-format.service';

/** Reversal fields the API returns on each payment (not yet on the shared BillingPayment contract). */
type InvoicePayment = BillingPayment & { reversalOfPaymentId?: number | null; isReversed?: boolean };

@Component({
  selector: 'app-billing-invoices-page',
  imports: [
    HmsDatePipe,
    HmsMoneyPipe,
    FormsModule,
    SurfacePanelComponent,
    HmsCrudEmptyStateComponent,
    HmsFilterChipsComponent,
    HmsTableLoadingBodyComponent,
    TableModule,
    ButtonModule,
    DialogModule,
    InputTextModule,
    InputNumberModule,
    SelectModule,
    TagModule,
  ],
  templateUrl: './invoices.page.html',
  styleUrl: './invoices.page.scss',
})
export class BillingInvoicesPage implements OnDestroy {
  private readonly api = inject(BillingApiService);
  private readonly formats = inject(HospitalFormatService);
  private readonly messages = inject(MessageService);
  private readonly confirm = inject(ConfirmationService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly auth = inject(AuthSessionService);

  rows: BillingInvoice[] = [];
  totalCount = 0;
  loading = false;
  searchInput = '';
  /** Search term the current rows were loaded with (for the empty state). */
  appliedSearch = '';
  statusFilter: string | null = null;
  readonly pageSize = 20;
  tablePageSize = this.pageSize;
  first = 0;
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  get showPaginator(): boolean {
    return showCrudPaginator(this.totalCount, this.tablePageSize);
  }

  readonly statusOptions = [
    { label: 'All', value: null },
    { label: 'Unpaid', value: 'Issued' },
    { label: 'Partial', value: 'PartiallyPaid' },
    { label: 'Paid', value: 'Paid' },
    { label: 'Void', value: 'Void' },
  ];

  readonly statusChips: HmsFilterChip<string | null>[] = this.statusOptions.map((o) => ({
    label: o.label,
    value: o.value,
  }));

  readonly payMethods = [
    { label: 'Cash', value: 'Cash' },
    { label: 'Card', value: 'Card' },
    { label: 'Bank Transfer', value: 'BankTransfer' },
    { label: 'Other', value: 'Other' },
  ];

  detail: BillingInvoice | null = null;
  detailOpen = false;
  openingId: number | null = null;

  fromVisitOpen = false;
  fromVisitId: number | null = null;
  fromVisitNotes = '';
  saving = false;

  payOpen = false;
  payMethod = 'Cash';
  payAmount = 0;
  payTendered: number | null = null;
  payPrintReceipt = true;
  payRef = '';
  payNotes = '';

  lineOpen = false;
  lineDesc = '';
  lineQty = 1;
  linePrice = 0;
  lineDiscount = 0;

  reverseOpen = false;
  reverseReason = '';
  reversing: BillingPayment | null = null;

  get countText(): string {
    if (this.totalCount === 0) return 'No invoices';
    const from = this.first + 1;
    const to = Math.min(this.first + this.rows.length, this.totalCount);
    return `Showing ${from}–${to} of ${this.totalCount}`;
  }

  get payChange(): number {
    if (this.payMethod !== 'Cash' || this.payTendered == null) return 0;
    return Math.max(0, this.payTendered - (this.payAmount || 0));
  }

  get hasFilters(): boolean {
    return !!this.appliedSearch || this.statusFilter != null;
  }

  /** Reversals are negative rows, so a fully reversed invoice nets to zero and may be voided. */
  get canVoid(): boolean {
    if (!this.detail || this.detail.status === 'Void') return false;
    const net = this.detail.payments.reduce((sum, p) => sum + p.amount, 0);
    return Math.abs(net) < 0.005;
  }

  isReversal(p: BillingPayment): boolean {
    return (p as InvoicePayment).reversalOfPaymentId != null;
  }

  isReversed(p: BillingPayment): boolean {
    return (p as InvoicePayment).isReversed === true;
  }

  canReverse(p: BillingPayment): boolean {
    return this.detail?.status !== 'Void' && !this.isReversal(p) && !this.isReversed(p);
  }

  ngOnDestroy(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
  }

  onLazyLoad(event: TableLazyLoadEvent): void {
    const { page, pageSize, first } = normalizeLazyPage(event, this.pageSize);
    this.tablePageSize = pageSize;
    this.first = first;
    this.loading = true;
    const search = this.searchInput.trim();
    this.api
      .getInvoices({
        page,
        pageSize,
        search: search || undefined,
        status: this.statusFilter || undefined,
      })
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (res) => {
          this.rows = res.items;
          this.totalCount = res.totalCount;
          this.appliedSearch = search;
          this.cdr.markForCheck();
        },
        error: (err) =>
          this.messages.add({
            severity: 'error',
            summary: 'Invoices',
            detail: apiErrorMessage(err, 'Could not load invoices.'),
          }),
      });
  }

  refresh(): void {
    this.first = 0;
    this.onLazyLoad({ first: 0, rows: this.tablePageSize });
  }

  onSearchInput(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.refresh(), 350);
  }

  searchNow(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.refresh();
  }

  setStatus(value: string | null): void {
    this.statusFilter = value;
    this.refresh();
  }

  clearFilters(): void {
    this.searchInput = '';
    this.statusFilter = null;
    this.refresh();
  }

  statusLabel(status: string): string {
    if (status === 'PartiallyPaid') return 'Partial';
    if (status === 'Issued') return 'Unpaid';
    return status;
  }

  private loadInvoice(id: number): Observable<BillingInvoice> {
    return this.api.getInvoice(id);
  }

  openDetail(row: BillingInvoice): void {
    this.openingId = row.id;
    this.loadInvoice(row.id)
      .pipe(finalize(() => (this.openingId = null)))
      .subscribe({
        next: (inv) => {
          this.detail = inv;
          this.detailOpen = true;
          this.cdr.markForCheck();
        },
        error: (err) =>
          this.messages.add({
            severity: 'error',
            summary: 'Invoice',
            detail: apiErrorMessage(err, 'Could not load invoice.'),
          }),
      });
  }

  /** Row CTA "Collect": load the invoice and go straight to the payment dialog. */
  collect(row: BillingInvoice): void {
    this.openingId = row.id;
    this.loadInvoice(row.id)
      .pipe(finalize(() => (this.openingId = null)))
      .subscribe({
        next: (inv) => {
          this.detail = inv;
          this.openPay();
          this.cdr.markForCheck();
        },
        error: (err) =>
          this.messages.add({
            severity: 'error',
            summary: 'Invoice',
            detail: apiErrorMessage(err, 'Could not load invoice.'),
          }),
      });
  }

  /** Row CTA "Receipt": load the invoice (lines + payments) and print the 80mm receipt. */
  receipt(row: BillingInvoice): void {
    this.openingId = row.id;
    this.loadInvoice(row.id)
      .pipe(finalize(() => (this.openingId = null)))
      .subscribe({
        next: (inv) => this.print(inv),
        error: (err) =>
          this.messages.add({
            severity: 'error',
            summary: 'Invoice',
            detail: apiErrorMessage(err, 'Could not load invoice.'),
          }),
      });
  }

  openFromVisit(): void {
    this.fromVisitId = null;
    this.fromVisitNotes = '';
    this.fromVisitOpen = true;
  }

  createFromVisit(): void {
    if (!this.fromVisitId || this.fromVisitId <= 0) {
      this.messages.add({ severity: 'warn', summary: 'Validation', detail: 'Enter a visit id.' });
      return;
    }
    this.saving = true;
    this.api
      .createFromVisit({ patientVisitId: this.fromVisitId, notes: this.fromVisitNotes || null })
      .pipe(finalize(() => (this.saving = false)))
      .subscribe({
        next: (inv) => {
          this.fromVisitOpen = false;
          this.messages.add({ severity: 'success', summary: 'Invoice', detail: `${inv.invoiceNo} created.` });
          this.refresh();
          this.openDetail(inv);
        },
        error: (err) =>
          this.messages.add({
            severity: 'error',
            summary: 'Invoice',
            detail: apiErrorMessage(err, 'Could not create invoice.'),
          }),
      });
  }

  openPay(): void {
    if (!this.detail) return;
    this.payMethod = 'Cash';
    this.payAmount = this.detail.balanceAmount;
    this.payTendered = null;
    this.payPrintReceipt = true;
    this.payRef = '';
    this.payNotes = '';
    this.payOpen = true;
  }

  recordPayment(): void {
    if (!this.detail) return;
    const invoice = this.detail;
    const tendered = this.payMethod === 'Cash' ? this.payTendered : null;
    const change = this.payChange;
    const printAfter = this.payPrintReceipt;
    this.saving = true;
    this.api
      .recordPayment({
        invoiceId: invoice.id,
        method: this.payMethod,
        amount: this.payAmount,
        referenceNo: this.payRef || null,
        notes: this.payNotes || null,
      })
      .pipe(finalize(() => (this.saving = false)))
      .subscribe({
        next: (p) => {
          this.payOpen = false;
          this.messages.add({ severity: 'success', summary: 'Payment', detail: `${p.paymentNo} recorded.` });
          this.loadInvoice(invoice.id).subscribe({
            next: (inv) => {
              this.detail = inv;
              if (printAfter) this.print(inv, tendered, change);
              this.cdr.markForCheck();
            },
          });
          this.refresh();
        },
        error: (err) =>
          this.messages.add({
            severity: 'error',
            summary: 'Payment',
            detail: apiErrorMessage(err, 'Could not record payment.'),
          }),
      });
  }

  openReverse(p: BillingPayment): void {
    this.reversing = p;
    this.reverseReason = '';
    this.reverseOpen = true;
  }

  reversePayment(): void {
    if (!this.detail || !this.reversing) return;
    const invoice = this.detail;
    const original = this.reversing;
    const reason = this.reverseReason.trim();
    if (!reason) {
      this.messages.add({ severity: 'warn', summary: 'Validation', detail: 'Enter a reason.' });
      return;
    }
    this.saving = true;
    this.api
      .reversePayment(original.id, reason)
      .pipe(finalize(() => (this.saving = false)))
      .subscribe({
        next: () => {
          this.reverseOpen = false;
          this.messages.add({ severity: 'success', summary: 'Payment', detail: `${original.paymentNo} reversed.` });
          this.loadInvoice(invoice.id).subscribe({
            next: (inv) => {
              this.detail = inv;
              this.cdr.markForCheck();
            },
          });
          this.refresh();
        },
        error: (err) =>
          this.messages.add({
            severity: 'error',
            summary: 'Payment',
            detail: apiErrorMessage(err, 'Could not reverse payment.'),
          }),
      });
  }

  openAddLine(): void {
    this.lineDesc = '';
    this.lineQty = 1;
    this.linePrice = 0;
    this.lineDiscount = 0;
    this.lineOpen = true;
  }

  addLine(): void {
    if (!this.detail) return;
    this.saving = true;
    this.api
      .addManualLine(this.detail.id, {
        description: this.lineDesc,
        qty: this.lineQty,
        unitPrice: this.linePrice,
        discount: this.lineDiscount,
      })
      .pipe(finalize(() => (this.saving = false)))
      .subscribe({
        next: (inv) => {
          this.lineOpen = false;
          this.detail = inv;
          this.messages.add({ severity: 'success', summary: 'Invoice', detail: 'Line added.' });
          this.refresh();
          this.cdr.markForCheck();
        },
        error: (err) =>
          this.messages.add({
            severity: 'error',
            summary: 'Invoice',
            detail: apiErrorMessage(err, 'Could not add line.'),
          }),
      });
  }

  voidInvoice(): void {
    if (!this.detail) return;
    const inv = this.detail;
    this.confirm.confirm({
      header: 'Void invoice?',
      message: `Void invoice <b>${inv.invoiceNo}</b> for ${inv.patientName.replace(/[&<>"']/g, '')}? A voided invoice can't be paid or edited.`,
      acceptLabel: 'Void invoice',
      rejectLabel: 'Cancel',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => {
        this.api.voidInvoice(inv.id).subscribe({
          next: (updated) => {
            this.detail = updated;
            this.messages.add({ severity: 'success', summary: 'Invoice', detail: 'Voided.' });
            this.refresh();
            this.cdr.markForCheck();
          },
          error: (err) =>
            this.messages.add({
              severity: 'error',
              summary: 'Invoice',
              detail: apiErrorMessage(err, 'Could not void invoice.'),
            }),
        });
      },
    });
  }

  printReceipt(): void {
    if (!this.detail) return;
    this.print(this.detail);
  }

  private print(inv: BillingInvoice, tendered: number | null = null, change: number | null = null): void {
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

  statusSeverity(status: string): 'success' | 'info' | 'warn' | 'danger' | 'secondary' {
    switch (status) {
      case 'Paid':
        return 'success';
      case 'PartiallyPaid':
        return 'warn';
      case 'Void':
        return 'secondary';
      case 'Issued':
        return 'danger';
      default:
        return 'secondary';
    }
  }
}
