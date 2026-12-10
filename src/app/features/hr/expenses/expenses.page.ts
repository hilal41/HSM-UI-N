import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { catchError, finalize, of } from 'rxjs';
import { HrApiService } from '../../../core/api/hr-api.service';
import type { Expense, ExpenseCategory, HrExpenseSummary } from '../../../core/models/api-contracts';
import { MenuPermissionService } from '../../../core/services/menu-permission.service';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import {
  HmsFilterChipsComponent,
  type HmsFilterChip,
} from '../../../shared/components/hms-filter-chips/hms-filter-chips.component';
import { HmsTableLoadingBodyComponent } from '../../../shared/components/hms-table-loading-body/hms-table-loading-body.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';
import { apiErrorMessage, normalizeLazyPage, showCrudPaginator } from '../../../shared/utils/crud-page.state';
import { HmsDatePipe } from '../../../shared/pipes/hms-date.pipe';
import { HmsMoneyPipe } from '../../../shared/pipes/hms-money.pipe';

type ExpensePeriod = 'all' | 'this-month' | 'last-month' | 'last-7' | 'custom';

@Component({
  selector: 'app-hr-expenses-page',
  imports: [
    HmsDatePipe,
    HmsMoneyPipe,
    FormsModule,
    SurfacePanelComponent,
    HmsCrudEmptyStateComponent,
    HmsFilterChipsComponent,
    HmsTableLoadingBodyComponent,
    TableModule,
    TagModule,
    MessageModule,
    ButtonModule,
    DialogModule,
    InputTextModule,
    InputNumberModule,
    TextareaModule,
    SelectModule,
    DatePickerModule,
  ],
  templateUrl: './expenses.page.html',
  styleUrl: './expenses.page.scss',
})
export class HrExpensesPage implements OnInit {
  private readonly api = inject(HrApiService);
  private readonly messages = inject(MessageService);
  private readonly confirm = inject(ConfirmationService);
  private readonly cdr = inject(ChangeDetectorRef);
  readonly menuPerms = inject(MenuPermissionService);

  rows: Expense[] = [];
  totalCount = 0;
  approvedTotal = 0;
  loading = false;
  saving = false;
  readonly pageSize = 20;
  tablePageSize = this.pageSize;
  first = 0;

  statusFilter: string | null = null;
  categoryFilter: number | null = null;
  period: ExpensePeriod = 'all';
  fromDate: Date | null = null;
  toDate: Date | null = null;

  /** Status counts for the chips (expense summary for the same date range; all categories). */
  summary: HrExpenseSummary | null = null;

  categories: ExpenseCategory[] = [];
  categoryOptions: { label: string; value: number | null }[] = [{ label: 'All categories', value: null }];

  selected: Expense | null = null;
  dialogOpen = false;
  editingId: number | null = null;
  rejectOpen = false;
  rejectReason = '';
  actionBusy = false;

  formDate: Date = new Date();
  formCategoryId: number | null = null;
  formAmount = 0;
  formDescription = '';
  formReference = '';

  readonly periodOptions: { label: string; value: ExpensePeriod }[] = [
    { label: 'All dates', value: 'all' },
    { label: 'This month', value: 'this-month' },
    { label: 'Last month', value: 'last-month' },
    { label: 'Last 7 days', value: 'last-7' },
    { label: 'Custom range', value: 'custom' },
  ];

  readonly statusOptions = [
    { label: 'All', value: null },
    { label: 'Draft', value: 'Draft' },
    { label: 'Submitted', value: 'Submitted' },
    { label: 'Approved', value: 'Approved' },
    { label: 'Rejected', value: 'Rejected' },
  ];

  get statusChips(): HmsFilterChip<string | null>[] {
    const byStatus = this.categoryFilter == null ? this.summary?.byStatus : null;
    const count = (s: string | null): number | null => {
      if (!byStatus) return null;
      if (s == null) return byStatus.reduce((sum, r) => sum + r.count, 0);
      return byStatus.find((r) => r.status === s)?.count ?? 0;
    };
    return this.statusOptions.map((o) => ({
      label: o.value === 'Submitted' ? 'Pending' : o.label,
      value: o.value,
      count: count(o.value),
    }));
  }

  get countText(): string {
    if (this.totalCount === 0) return 'No claims';
    const from = this.first + 1;
    const to = Math.min(this.first + this.rows.length, this.totalCount);
    return `Showing ${from}–${to} of ${this.totalCount}`;
  }

  get hasFilters(): boolean {
    return this.statusFilter != null || this.categoryFilter != null || this.period !== 'all';
  }

  get showPaginator(): boolean {
    return showCrudPaginator(this.totalCount, this.tablePageSize);
  }

  ngOnInit(): void {
    this.api.getExpenseCategories().subscribe({
      next: (cats) => {
        this.categories = cats;
        this.categoryOptions = [
          { label: 'All categories', value: null },
          ...cats.map((c) => ({ label: c.name, value: c.id })),
        ];
        if (cats.length > 0) this.formCategoryId = cats[0].id;
      },
    });
    this.loadSummary();
  }

  onLazyLoad(event: TableLazyLoadEvent): void {
    const { page, pageSize, first } = normalizeLazyPage(event, this.pageSize);
    this.tablePageSize = pageSize;
    this.first = first;
    this.loading = true;
    this.api
      .getExpenses({
        page,
        pageSize,
        status: this.statusFilter ?? undefined,
        categoryId: this.categoryFilter ?? undefined,
        fromDate: this.fromDate?.toISOString(),
        toDate: this.toDate?.toISOString(),
      })
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (res) => {
          this.rows = res.items;
          this.totalCount = res.totalCount;
          this.approvedTotal = res.approvedTotal;
          if (this.selected) {
            this.selected = res.items.find((r) => r.id === this.selected!.id) ?? this.selected;
          }
          this.cdr.markForCheck();
        },
        error: (err) =>
          this.messages.add({
            severity: 'error',
            summary: 'Expenses',
            detail: apiErrorMessage(err, 'Could not load expenses.'),
          }),
      });
  }

  private loadSummary(): void {
    this.api
      .getExpenseSummary(this.fromDate?.toISOString(), this.toDate?.toISOString())
      .pipe(catchError(() => of(null)))
      .subscribe((s) => {
        this.summary = s;
        this.cdr.markForCheck();
      });
  }

  refresh(): void {
    this.first = 0;
    this.onLazyLoad({ first: 0, rows: this.tablePageSize });
    this.loadSummary();
  }

  setStatus(value: string | null): void {
    this.statusFilter = value;
    this.refresh();
  }

  applyFilters(): void {
    this.refresh();
  }

  onPeriodChange(value: ExpensePeriod): void {
    this.period = value;
    const now = new Date();
    const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
    switch (value) {
      case 'all':
        this.fromDate = null;
        this.toDate = null;
        break;
      case 'this-month':
        this.fromDate = new Date(now.getFullYear(), now.getMonth(), 1);
        this.toDate = null;
        break;
      case 'last-month':
        this.fromDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        this.toDate = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59);
        break;
      case 'last-7': {
        const from = startOfDay(now);
        from.setDate(from.getDate() - 6);
        this.fromDate = from;
        this.toDate = null;
        break;
      }
      case 'custom':
        // Keep the current dates; the from/to pickers appear in the header.
        return;
    }
    this.refresh();
  }

  clearFilters(): void {
    this.statusFilter = null;
    this.categoryFilter = null;
    this.period = 'all';
    this.fromDate = null;
    this.toDate = null;
    this.refresh();
  }

  selectRow(row: Expense): void {
    this.selected = this.selected?.id === row.id ? null : row;
  }

  openCreate(): void {
    this.editingId = null;
    this.formDate = new Date();
    this.formAmount = 0;
    this.formDescription = '';
    this.formReference = '';
    if (this.categories.length > 0) this.formCategoryId = this.categories[0].id;
    this.dialogOpen = true;
  }

  openEdit(row: Expense): void {
    if (row.status !== 'Draft' && row.status !== 'Rejected') return;
    this.editingId = row.id;
    this.formDate = new Date(row.expenseDate);
    this.formCategoryId = row.categoryId;
    this.formAmount = row.amount;
    this.formDescription = row.description;
    this.formReference = row.referenceNote ?? '';
    this.dialogOpen = true;
  }

  save(): void {
    if (!this.formCategoryId || !this.formDescription.trim() || this.formAmount <= 0) {
      this.messages.add({ severity: 'warn', summary: 'Validation', detail: 'Category, description, and amount are required.' });
      return;
    }
    this.saving = true;
    const body = {
      expenseDate: this.formDate.toISOString(),
      categoryId: this.formCategoryId,
      amount: this.formAmount,
      description: this.formDescription.trim(),
      referenceNote: this.formReference.trim() || null,
    };
    const req =
      this.editingId == null
        ? this.api.createExpense(body)
        : this.api.updateExpense(this.editingId, body);
    req.pipe(finalize(() => (this.saving = false))).subscribe({
      next: (saved) => {
        this.dialogOpen = false;
        this.messages.add({ severity: 'success', summary: 'Expense', detail: 'Saved.' });
        if (saved) this.selected = saved;
        this.refresh();
      },
      error: (err) =>
        this.messages.add({
          severity: 'error',
          summary: 'Expense',
          detail: apiErrorMessage(err, 'Save failed.'),
        }),
    });
  }

  submitSelected(): void {
    const row = this.selected;
    if (!row) return;
    this.actionBusy = true;
    this.api
      .submitExpense(row.id)
      .pipe(finalize(() => (this.actionBusy = false)))
      .subscribe({
        next: (updated) => {
          this.messages.add({ severity: 'success', summary: 'Expense', detail: 'Submitted for approval.' });
          this.selected = updated ?? null;
          this.refresh();
        },
        error: (err) =>
          this.messages.add({ severity: 'error', summary: 'Expense', detail: apiErrorMessage(err, 'Submit failed.') }),
      });
  }

  approveSelected(): void {
    const row = this.selected;
    if (!row) return;
    const amount = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(row.amount);
    this.confirm.confirm({
      header: 'Approve claim?',
      message: `Approve the ${row.categoryName} claim of <b>${amount}</b>? It will count against this branch's petty cash.`,
      acceptLabel: 'Approve claim',
      rejectLabel: 'Cancel',
      accept: () => {
        this.actionBusy = true;
        this.api
          .approveExpense(row.id)
          .pipe(finalize(() => (this.actionBusy = false)))
          .subscribe({
            next: (updated) => {
              this.messages.add({ severity: 'success', summary: 'Expense', detail: 'Approved.' });
              this.selected = updated ?? null;
              this.refresh();
            },
            error: (err) =>
              this.messages.add({
                severity: 'error',
                summary: 'Expense',
                detail: apiErrorMessage(err, 'Approve failed.'),
              }),
          });
      },
    });
  }

  openReject(): void {
    if (!this.selected) return;
    this.rejectReason = '';
    this.rejectOpen = true;
  }

  confirmReject(): void {
    const row = this.selected;
    if (!row) return;
    this.actionBusy = true;
    this.api
      .rejectExpense(row.id, { reason: this.rejectReason.trim() || null })
      .pipe(finalize(() => (this.actionBusy = false)))
      .subscribe({
        next: (updated) => {
          this.rejectOpen = false;
          this.messages.add({ severity: 'success', summary: 'Expense', detail: 'Rejected.' });
          this.selected = updated ?? null;
          this.refresh();
        },
        error: (err) =>
          this.messages.add({
            severity: 'error',
            summary: 'Expense',
            detail: apiErrorMessage(err, 'Reject failed.'),
          }),
      });
  }

  statusLabel(status: string): string {
    return status === 'Submitted' ? 'Pending' : status;
  }

  statusSeverity(status: string): 'success' | 'info' | 'warn' | 'danger' | 'secondary' {
    switch (status) {
      case 'Approved':
        return 'success';
      case 'Submitted':
        return 'warn';
      case 'Rejected':
        return 'danger';
      case 'Draft':
        return 'secondary';
      default:
        return 'secondary';
    }
  }

  canEdit(row: Expense): boolean {
    return row.status === 'Draft' || row.status === 'Rejected';
  }
}
