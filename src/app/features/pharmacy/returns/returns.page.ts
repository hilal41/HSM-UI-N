import { DecimalPipe } from '@angular/common';
import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { catchError, finalize, map, Observable, of, switchMap, throwError } from 'rxjs';
import { PharmacyApiService } from '../../../core/api/pharmacy-api.service';
import {
  PHRMY_PAYMENT_METHODS,
  type PhrmyPaymentMethod,
  type PhrmyReturn,
  type PhrmySale,
} from '../../../core/models/api-contracts';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import { HmsTableLoadingBodyComponent } from '../../../shared/components/hms-table-loading-body/hms-table-loading-body.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';
import { showCrudPaginator } from '../../../shared/utils/crud-page.state';
import { HmsDatePipe } from '../../../shared/pipes/hms-date.pipe';

@Component({
  selector: 'app-pharmacy-returns-page',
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
    InputNumberModule,
  ],
  templateUrl: './returns.page.html',
  styleUrl: './returns.page.scss',
})
export class PharmacyReturnsPage {
  private readonly api = inject(PharmacyApiService);
  private readonly messages = inject(MessageService);
  private readonly cdr = inject(ChangeDetectorRef);

  rows: PhrmyReturn[] = [];
  totalCount = 0;
  loading = false;
  searchInput = '';
  appliedSearch = '';
  first = 0;
  readonly pageSize = 20;
  tablePageSize = this.pageSize;

  get showPaginator(): boolean {
    return showCrudPaginator(this.totalCount, this.tablePageSize);
  }

  createOpen = false;
  saleIdInput = '';
  sale: PhrmySale | null = null;
  reason = '';
  /** How the refund leaves the counter. The customer's own khata is cleared first. */
  refundMethod: PhrmyPaymentMethod = 'Cash';
  readonly methods = PHRMY_PAYMENT_METHODS;
  returnQtys: Record<number, number> = {};
  saving = false;
  lookingUp = false;

  get selectedLineCount(): number {
    if (!this.sale) return 0;
    return this.sale.lines.filter((l) => (this.returnQtys[l.id] ?? 0) > 0).length;
  }

  /** How much of a sale line can still come back. */
  returnableQty(line: { qty: number; returnedQty?: number }): number {
    return Math.max(0, line.qty - (line.returnedQty ?? 0));
  }

  /**
   * What the customer actually paid for one unit of a line — its share of the sale's discount and
   * tax. Refunding the list price would give back more than was taken.
   */
  netUnitPrice(line: { unitPrice: number }): number {
    if (!this.sale || this.sale.subTotal <= 0) return line.unitPrice;
    const factor = (this.sale.subTotal - this.sale.discount + this.sale.tax) / this.sale.subTotal;
    return line.unitPrice * Math.max(0, factor);
  }

  /** The refund this return will produce, before anything is applied to the khata. */
  get refundEstimate(): number {
    if (!this.sale) return 0;
    const total = this.sale.lines.reduce(
      (sum, l) => sum + this.netUnitPrice(l) * (this.returnQtys[l.id] ?? 0),
      0,
    );
    return Math.round(total * 100) / 100;
  }

  /** Part of the refund that just clears what is still owed on this sale — no cash moves. */
  get refundToKhata(): number {
    if (!this.sale) return 0;
    return Math.min(this.refundEstimate, this.sale.balanceAmount ?? 0);
  }

  get refundInCash(): number {
    return Math.round((this.refundEstimate - this.refundToKhata) * 100) / 100;
  }

  qtyOf(row: PhrmyReturn): number {
    return (row.lines ?? []).reduce((s, l) => s + (l.qty || 0), 0);
  }

  refundOf(row: PhrmyReturn): number {
    return (row.lines ?? []).reduce((s, l) => s + (l.refundAmount || 0), 0);
  }

  statusSeverity(status: string): 'success' | 'warn' | 'danger' | 'secondary' {
    const s = (status ?? '').toLowerCase();
    if (s.includes('pending')) return 'warn';
    if (s.includes('reject') || s.includes('cancel')) return 'danger';
    if (s.includes('complete') || s.includes('restock') || s.includes('approved')) return 'success';
    return 'secondary';
  }

  applySearch(): void {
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
      .getReturns({ page, pageSize: rows, search: this.appliedSearch || undefined })
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (res) => {
          this.rows = res.items;
          this.totalCount = res.totalCount;
          this.cdr.markForCheck();
        },
        error: () =>
          this.messages.add({ severity: 'error', summary: 'Returns', detail: 'Could not load returns.' }),
      });
  }

  openCreate(): void {
    this.saleIdInput = '';
    this.sale = null;
    this.reason = '';
    this.returnQtys = {};
    this.createOpen = true;
  }

  /** Finds the sale by its sale number first, then falls back to a numeric sale ID. */
  loadSale(): void {
    const input = this.saleIdInput.trim();
    if (!input) return;
    this.lookingUp = true;
    const byNo$: Observable<number | null> = this.api.getSales({ page: 1, pageSize: 10, search: input }).pipe(
      map((res) => res.items.find((s) => s.saleNo.toLowerCase() === input.toLowerCase())?.id ?? null),
      catchError(() => of(null)),
    );
    byNo$
      .pipe(
        switchMap((id) => {
          const resolved = id ?? (Number(input) > 0 ? Number(input) : null);
          return resolved ? this.api.getSale(resolved) : throwError(() => new Error('not found'));
        }),
        finalize(() => (this.lookingUp = false)),
      )
      .subscribe({
        next: (sale) => {
          this.sale = sale;
          this.returnQtys = {};
          for (const l of sale.lines) this.returnQtys[l.id] = 0;
          this.cdr.markForCheck();
        },
        error: () =>
          this.messages.add({ severity: 'error', summary: 'Returns', detail: 'Sale not found.' }),
      });
  }

  submitReturn(): void {
    if (!this.sale) return;
    const lines = this.sale.lines
      .filter((l) => (this.returnQtys[l.id] ?? 0) > 0)
      .map((l) => ({ saleLineId: l.id, qty: this.returnQtys[l.id] }));
    if (lines.length === 0) return;
    this.saving = true;
    this.api
      .createReturn({
        saleId: this.sale.id,
        reason: this.reason || null,
        refundMethod: this.refundMethod,
        lines,
      })
      .pipe(finalize(() => (this.saving = false)))
      .subscribe({
        next: (created) => {
          this.createOpen = false;
          this.sale = null;
          this.messages.add({
            severity: 'success',
            summary: created.returnNo,
            detail:
              (created.appliedToBalance ?? 0) > 0
                ? `${(created.refundTotal ?? 0).toFixed(2)} refunded · ` +
                  `${(created.appliedToBalance ?? 0).toFixed(2)} taken off the khata`
                : `${(created.refundTotal ?? 0).toFixed(2)} refunded in ${this.refundMethod.toLowerCase()}`,
          });
          this.first = 0;
          this.onLazyLoad({ first: 0, rows: this.tablePageSize });
        },
        error: (err) =>
          this.messages.add({
            severity: 'error',
            summary: 'Returns',
            detail: err?.error?.message ?? 'Return failed.',
          }),
      });
  }
}
