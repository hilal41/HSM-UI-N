import { DecimalPipe } from '@angular/common';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { catchError, finalize, of } from 'rxjs';
import { PharmacyApiService } from '../../../core/api/pharmacy-api.service';
import {
  PHRMY_PAYMENT_METHODS,
  type PhrmyCustomer,
  type PhrmyCustomerLedgerRow,
  type PhrmyCustomerRequest,
  type PhrmyPaymentMethod,
} from '../../../core/models/api-contracts';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import {
  HmsFilterChipsComponent,
  type HmsFilterChip,
} from '../../../shared/components/hms-filter-chips/hms-filter-chips.component';
import { HmsStatCardsComponent, type HmsStatCard } from '../../../shared/components/hms-stat-cards/hms-stat-cards.component';
import { HmsTableLoadingBodyComponent } from '../../../shared/components/hms-table-loading-body/hms-table-loading-body.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';
import { HmsDatePipe } from '../../../shared/pipes/hms-date.pipe';
import { HmsMoneyPipe } from '../../../shared/pipes/hms-money.pipe';
import { showCrudPaginator } from '../../../shared/utils/crud-page.state';

type CustomerFilter = 'all' | 'owing' | 'active';

/**
 * Khata (credit) customers: who owes what, and the money received against it.
 *
 * The balance shown is always computed by the API from the customer's own history
 * (opening + unpaid sales − receipts), so nothing here can drift out of step with the sales.
 */
@Component({
  selector: 'app-pharmacy-customers-page',
  imports: [
    DecimalPipe,
    FormsModule,
    SurfacePanelComponent,
    HmsCrudEmptyStateComponent,
    HmsFilterChipsComponent,
    HmsStatCardsComponent,
    HmsTableLoadingBodyComponent,
    HmsDatePipe,
    HmsMoneyPipe,
    TableModule,
    MessageModule,
    ButtonModule,
    DialogModule,
    InputTextModule,
    InputNumberModule,
    ToggleSwitchModule,
    TagModule,
  ],
  templateUrl: './customers.page.html',
  styleUrl: './customers.page.scss',
})
export class PharmacyCustomersPage implements OnInit {
  private readonly api = inject(PharmacyApiService);
  private readonly confirm = inject(ConfirmationService);
  private readonly messages = inject(MessageService);
  private readonly cdr = inject(ChangeDetectorRef);

  rows: PhrmyCustomer[] = [];
  totalCount = 0;
  loading = false;
  searchInput = '';
  appliedSearch = '';
  filter: CustomerFilter = 'all';
  first = 0;
  readonly pageSize = 20;
  tablePageSize = this.pageSize;

  allCount: number | null = null;
  owingCount: number | null = null;
  activeCount: number | null = null;
  outstandingTotal = 0;

  tried = false;
  dialogOpen = false;
  saving = false;
  editing: PhrmyCustomer | null = null;
  form: PhrmyCustomerRequest = this.emptyForm();

  // Receive money against a khata
  payOpen = false;
  paying = false;
  payCustomer: PhrmyCustomer | null = null;
  payAmount: number | null = null;
  payMethod: PhrmyPaymentMethod = 'Cash';
  payReference = '';
  payNote = '';
  readonly methods = PHRMY_PAYMENT_METHODS;

  // Statement
  statementOpen = false;
  statementLoading = false;
  statementCustomer: PhrmyCustomer | null = null;
  statementRows: PhrmyCustomerLedgerRow[] = [];

  get showPaginator(): boolean {
    return showCrudPaginator(this.totalCount, this.tablePageSize);
  }

  get hasActiveFilter(): boolean {
    return this.appliedSearch.length > 0 || this.filter !== 'all';
  }

  get chips(): HmsFilterChip<CustomerFilter>[] {
    return [
      { label: 'All', value: 'all', count: this.allCount },
      { label: 'Owing', value: 'owing', count: this.owingCount },
      { label: 'Active', value: 'active', count: this.activeCount },
    ];
  }

  get stats(): HmsStatCard[] {
    return [
      {
        label: 'Customers owing',
        value: this.owingCount ?? 0,
        note: 'khata accounts with a balance',
        tone: 'neutral',
      },
      {
        label: 'Total outstanding',
        value: this.outstandingTotal.toFixed(2),
        note: 'money out on credit',
        tone: this.outstandingTotal > 0 ? 'warn' : 'ok',
      },
    ];
  }

  get countText(): string {
    if (this.loading && this.totalCount === 0) return 'Loading…';
    return `${this.totalCount.toLocaleString()} ${this.totalCount === 1 ? 'customer' : 'customers'}`;
  }

  get payBalance(): number {
    return this.payCustomer?.balance ?? 0;
  }

  get payInvalid(): boolean {
    const amount = this.payAmount ?? 0;
    return amount <= 0 || amount > this.payBalance + 0.004;
  }

  ngOnInit(): void {
    this.loadCounts();
  }

  reload(): void {
    this.first = 0;
    this.onLazyLoad({ first: 0, rows: this.tablePageSize });
    this.loadCounts();
  }

  onChip(value: unknown): void {
    this.filter = (value as CustomerFilter) ?? 'all';
    this.first = 0;
    this.onLazyLoad({ first: 0, rows: this.tablePageSize });
  }

  clearFilters(): void {
    this.searchInput = '';
    this.filter = 'all';
    this.reload();
  }

  onLazyLoad(event: TableLazyLoadEvent): void {
    const rows = event.rows ?? this.pageSize;
    this.tablePageSize = rows;
    this.first = event.first ?? 0;
    const page = Math.floor(this.first / rows) + 1;
    this.appliedSearch = this.searchInput.trim();
    this.loading = true;
    this.api
      .getCustomers({
        page,
        pageSize: rows,
        search: this.appliedSearch || undefined,
        activeOnly: this.filter === 'active' || undefined,
        withBalanceOnly: this.filter === 'owing' || undefined,
      })
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (res) => {
          this.rows = res.items;
          this.totalCount = res.totalCount;
          this.cdr.markForCheck();
        },
        error: () =>
          this.messages.add({ severity: 'error', summary: 'Customers', detail: 'Could not load customers.' }),
      });
  }

  /** Chip counts and the receivables total, in three cheap count-only calls. */
  private loadCounts(): void {
    const search = this.searchInput.trim() || undefined;
    this.api
      .getCustomers({ page: 1, pageSize: 1, search })
      .pipe(catchError(() => of(null)))
      .subscribe((res) => {
        this.allCount = res?.totalCount ?? null;
        this.cdr.markForCheck();
      });
    this.api
      .getCustomers({ page: 1, pageSize: 1, search, activeOnly: true })
      .pipe(catchError(() => of(null)))
      .subscribe((res) => {
        this.activeCount = res?.totalCount ?? null;
        this.cdr.markForCheck();
      });
    // The owing page carries the balances, so one call gives both the count and the total.
    this.api
      .getCustomers({ page: 1, pageSize: 200, search, withBalanceOnly: true })
      .pipe(catchError(() => of(null)))
      .subscribe((res) => {
        this.owingCount = res?.totalCount ?? null;
        this.outstandingTotal = (res?.items ?? []).reduce((s, c) => s + c.balance, 0);
        this.cdr.markForCheck();
      });
  }

  openCreate(): void {
    this.editing = null;
    this.form = this.emptyForm();
    this.tried = false;
    this.dialogOpen = true;
  }

  openEdit(row: PhrmyCustomer): void {
    this.editing = row;
    this.form = {
      code: row.code,
      name: row.name,
      phone: row.phone,
      cnic: row.cnic,
      address: row.address,
      creditLimit: row.creditLimit,
      openingBalance: row.openingBalance,
      notes: row.notes,
      isActive: row.isActive,
    };
    this.tried = false;
    this.dialogOpen = true;
  }

  save(): void {
    this.tried = true;
    if (!this.form.name.trim()) return;
    this.saving = true;
    const req$ = this.editing
      ? this.api.updateCustomer(this.editing.id, this.form)
      : this.api.createCustomer(this.form);
    req$.pipe(finalize(() => (this.saving = false))).subscribe({
      next: () => {
        this.dialogOpen = false;
        this.messages.add({ severity: 'success', summary: 'Customers', detail: 'Saved.' });
        this.reload();
      },
      error: (err) =>
        this.messages.add({
          severity: 'error',
          summary: 'Customers',
          detail: err?.error?.message ?? 'Save failed.',
        }),
    });
  }

  remove(row: PhrmyCustomer): void {
    this.confirm.confirm({
      header: 'Remove customer?',
      message: `Remove <strong>${this.escapeHtml(row.name)}</strong>? Past sales keep their history.`,
      icon: 'pi pi-trash',
      acceptLabel: 'Remove customer',
      rejectLabel: 'Cancel',
      acceptButtonStyleClass: 'p-button-danger',
      rejectButtonStyleClass: 'p-button-text',
      accept: () =>
        this.api.deleteCustomer(row.id).subscribe({
          next: () => {
            this.messages.add({ severity: 'success', summary: 'Customers', detail: 'Removed.' });
            this.reload();
          },
          error: (err) =>
            this.messages.add({
              severity: 'error',
              summary: 'Customers',
              detail: err?.error?.message ?? 'Could not remove the customer.',
            }),
        }),
    });
  }

  openReceive(row: PhrmyCustomer): void {
    this.payCustomer = row;
    this.payAmount = row.balance > 0 ? row.balance : null;
    this.payMethod = 'Cash';
    this.payReference = '';
    this.payNote = '';
    this.payOpen = true;
  }

  receive(): void {
    if (!this.payCustomer || this.payInvalid) return;
    this.paying = true;
    this.api
      .receiveCustomerPayment({
        customerId: this.payCustomer.id,
        method: this.payMethod,
        amount: this.payAmount ?? 0,
        referenceNo: this.payReference.trim() || null,
        notes: this.payNote.trim() || null,
      })
      .pipe(finalize(() => (this.paying = false)))
      .subscribe({
        next: (receipt) => {
          this.payOpen = false;
          this.messages.add({
            severity: 'success',
            summary: receipt.receiptNo,
            detail: `Received ${receipt.amount.toFixed(2)} · balance now ${(receipt.balanceAfter ?? 0).toFixed(2)}`,
          });
          this.reload();
        },
        error: (err) =>
          this.messages.add({
            severity: 'error',
            summary: 'Receive payment',
            detail: err?.error?.message ?? 'Could not record the payment.',
          }),
      });
  }

  openStatement(row: PhrmyCustomer): void {
    this.statementCustomer = row;
    this.statementRows = [];
    this.statementLoading = true;
    this.statementOpen = true;
    this.api
      .getCustomerStatement(row.id)
      .pipe(finalize(() => (this.statementLoading = false)))
      .subscribe({
        next: (res) => {
          this.statementCustomer = res.customer;
          this.statementRows = res.rows;
          this.cdr.markForCheck();
        },
        error: () =>
          this.messages.add({ severity: 'error', summary: 'Statement', detail: 'Could not load the statement.' }),
      });
  }

  entryLabel(entryType: string): string {
    switch (entryType) {
      case 'OpeningBalance':
        return 'Opening balance';
      case 'SaleCancelled':
        return 'Sale cancelled';
      default:
        return entryType;
    }
  }

  balanceTone(row: PhrmyCustomer): 'danger' | 'warn' | 'success' {
    if (row.balance <= 0) return 'success';
    if (row.creditLimit > 0 && row.balance >= row.creditLimit) return 'danger';
    return 'warn';
  }

  private escapeHtml(value: string): string {
    return value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  }

  private emptyForm(): PhrmyCustomerRequest {
    return {
      code: null,
      name: '',
      phone: null,
      cnic: null,
      address: null,
      creditLimit: 0,
      openingBalance: 0,
      notes: null,
      isActive: true,
    };
  }
}
