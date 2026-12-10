import { DecimalPipe } from '@angular/common';
import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { finalize } from 'rxjs';
import { PharmacyApiService } from '../../../core/api/pharmacy-api.service';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { HospitalFormatService } from '../../../core/services/hospital-format.service';
import type { PhrmySale } from '../../../core/models/api-contracts';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import { HmsTableLoadingBodyComponent } from '../../../shared/components/hms-table-loading-body/hms-table-loading-body.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';
import { showCrudPaginator } from '../../../shared/utils/crud-page.state';
import { downloadCsv } from '../../reports/csv-export.util';
import { HmsDatePipe } from '../../../shared/pipes/hms-date.pipe';
import { printPharmacySaleReceipt } from '../pharmacy-receipt.util';
import { ReceiptLetterheadService } from '../../../core/services/receipt-letterhead.service';

@Component({
  selector: 'app-pharmacy-sales-page',
  imports: [
    HmsDatePipe,
    DecimalPipe,
    FormsModule,
    SurfacePanelComponent,
    HmsCrudEmptyStateComponent,
    HmsTableLoadingBodyComponent,
    TableModule,
    TagModule,
    ButtonModule,
    DialogModule,
    InputTextModule,
  ],
  templateUrl: './sales.page.html',
  styles: `
    .sale-totals {
      margin: 10px 0 0 auto;
      max-width: 280px;
    }
    .sale-totals__grand > span {
      font-size: 15px;
      font-weight: 700 !important;
      color: var(--hms-color-text) !important;
    }
    .sale-notes {
      margin: 10px 0 0;
      font-size: 12.5px;
      color: var(--hms-color-text-muted);
    }
    .sale-owed > span:last-child {
      font-weight: 700;
      color: var(--hms-warn-text, #b45309);
    }
    .sale-payment > span {
      font-size: 12px;
      color: var(--hms-color-text-muted);
    }
    .sale-payment--reversed > span {
      color: var(--hms-bad-text, #b91c1c);
    }
    .sale-cancelled {
      margin: 10px 0 0;
      padding: 8px 10px;
      border-radius: 8px;
      background: var(--hms-bad-bg, #fef2f2);
      color: var(--hms-bad-text, #b91c1c);
      font-size: 12.5px;
    }
  `,
})
export class PharmacySalesPage {
  private readonly api = inject(PharmacyApiService);
  private readonly messages = inject(MessageService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly auth = inject(AuthSessionService);
  protected readonly formats = inject(HospitalFormatService);
  private readonly letterheads = inject(ReceiptLetterheadService);
  /** A sale being voided, while the reason is typed. */
  voidTarget: PhrmySale | null = null;
  voidReason = '';
  voiding = false;

  rows: PhrmySale[] = [];
  totalCount = 0;
  loading = false;
  exporting = false;
  searchInput = '';
  appliedSearch = '';
  first = 0;
  readonly pageSize = 20;
  tablePageSize = this.pageSize;

  get showPaginator(): boolean {
    return showCrudPaginator(this.totalCount, this.tablePageSize);
  }

  get countText(): string {
    if (this.loading && this.totalCount === 0) return 'Loading…';
    if (this.totalCount === 0) return '0 sales';
    const from = this.first + 1;
    const to = Math.min(this.first + this.rows.length, this.totalCount);
    return `Showing ${from}–${to} of ${this.totalCount.toLocaleString()}`;
  }

  detail: PhrmySale | null = null;
  detailOpen = false;

  isRx(row: PhrmySale): boolean {
    return (row.saleType ?? '').toLowerCase() === 'rx';
  }

  statusSeverity(status: string): 'success' | 'warn' | 'danger' | 'secondary' {
    const s = (status ?? '').toLowerCase();
    if (s.includes('return')) return 'warn';
    if (s.includes('cancel') || s.includes('void')) return 'danger';
    if (s.includes('complete') || s.includes('paid')) return 'success';
    return 'secondary';
  }

  applySearch(): void {
    this.appliedSearch = this.searchInput.trim();
    this.first = 0;
    this.onLazyLoad({ first: 0, rows: this.tablePageSize });
  }

  clearSearch(): void {
    this.searchInput = '';
    this.applySearch();
  }

  onLazyLoad(event: TableLazyLoadEvent): void {
    const rows = event.rows ?? this.pageSize;
    this.tablePageSize = rows;
    this.first = event.first ?? 0;
    const page = Math.floor(this.first / rows) + 1;
    this.appliedSearch = this.searchInput.trim();
    this.loading = true;
    this.api
      .getSales({ page, pageSize: rows, search: this.appliedSearch || undefined })
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (res) => {
          this.rows = res.items;
          this.totalCount = res.totalCount;
          this.cdr.markForCheck();
        },
        error: () =>
          this.messages.add({ severity: 'error', summary: 'Sales', detail: 'Could not load sales.' }),
      });
  }

  /** Exports every sale matching the current search (up to 1,000 rows). */
  exportCsv(): void {
    this.exporting = true;
    this.api
      .getSales({ page: 1, pageSize: 1000, search: this.appliedSearch || undefined })
      .pipe(finalize(() => (this.exporting = false)))
      .subscribe({
        next: (res) => {
          if (!res.items.length) {
            this.messages.add({ severity: 'info', summary: 'Export', detail: 'No sales to export.' });
            return;
          }
          downloadCsv(
            'pharmacy-sales',
            ['Sale no', 'Date', 'Customer', 'Type', 'Status', 'Lines', 'Subtotal', 'Discount', 'Tax', 'Total'],
            res.items.map((r) => [
              r.saleNo,
              r.saleDate,
              r.patientName || 'Walk-in',
              this.isRx(r) ? 'Rx' : 'Walk-in',
              r.status,
              r.lines?.length ?? '',
              r.subTotal,
              r.discount,
              r.tax,
              r.total,
            ]),
          );
        },
        error: () =>
          this.messages.add({ severity: 'error', summary: 'Export', detail: 'Could not export sales.' }),
      });
  }

  openDetail(row: PhrmySale): void {
    this.api.getSale(row.id).subscribe({
      next: (sale) => {
        this.detail = sale;
        this.detailOpen = true;
        this.cdr.markForCheck();
      },
      error: () =>
        this.messages.add({ severity: 'error', summary: 'Sales', detail: 'Could not load the receipt.' }),
    });
  }

  printReceipt(): void {
    if (!this.detail) return;
    const head = this.letterheads.letterhead();
    const user = this.auth.user();
    const fallbackCashier = user
      ? [user.firstName, user.lastName].filter(Boolean).join(' ') || user.userName
      : null;
    const cashPayment = (this.detail.payments ?? []).find((p) => p.method === 'Cash' && p.amount > 0);
    const ok = printPharmacySaleReceipt(this.detail, {
      hospitalName: head.title,
      branchName: head.branchName,
      address: head.address,
      phone: head.phone,
      licenseNumber: head.licenseNumber,
      taxNumber: head.taxNumber,
      currency: this.formats.currencySymbol(),
      dateText: this.formats.formatDate(this.detail.saleDate, 'datetime'),
      // The cashier who rang it up, not whoever is reprinting it.
      cashierName: this.detail.cashierName ?? fallbackCashier,
      tendered: cashPayment?.tenderedAmount ?? null,
      change: cashPayment?.changeAmount ?? null,
    });
    if (!ok) {
      this.messages.add({ severity: 'warn', summary: 'Print', detail: 'Allow pop-ups to print the receipt.' });
    }
  }

  /** How the money came in, for the receipt drawer. */
  paymentLabel(method: string): string {
    return method === 'BankTransfer' ? 'Bank transfer' : method;
  }

  isCancelled(sale: PhrmySale): boolean {
    return sale.status === 'Cancelled';
  }

  canVoid(sale: PhrmySale): boolean {
    return sale.status === 'Completed';
  }

  askVoid(sale: PhrmySale, event?: Event): void {
    event?.stopPropagation();
    this.voidTarget = sale;
    this.voidReason = '';
  }

  /**
   * Voids a sale rung up by mistake: stock goes back to the batch it came from, the payments are
   * reversed through today's drawer, and any khata balance it created disappears. A customer
   * bringing medicine back is a return, not a void.
   */
  confirmVoid(): void {
    const target = this.voidTarget;
    const reason = this.voidReason.trim();
    if (!target || !reason) return;
    this.voiding = true;
    this.api.cancelSale(target.id, reason).subscribe({
      next: (sale) => {
        this.voiding = false;
        this.voidTarget = null;
        this.messages.add({
          severity: 'success',
          summary: `${sale.saleNo} cancelled`,
          detail: 'Stock is back and the payment has been reversed.',
        });
        if (this.detail?.id === sale.id) this.detail = sale;
        this.onLazyLoad({ first: this.first, rows: this.tablePageSize });
      },
      error: (err) => {
        this.voiding = false;
        this.messages.add({
          severity: 'error',
          summary: 'Cancel failed',
          detail: err?.error?.message ?? 'Could not cancel the sale.',
        });
      },
    });
  }
}
