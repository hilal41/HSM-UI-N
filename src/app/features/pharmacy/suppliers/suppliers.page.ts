import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { catchError, finalize, of } from 'rxjs';
import { PharmacyApiService } from '../../../core/api/pharmacy-api.service';
import type { PhrmySupplier, PhrmySupplierRequest } from '../../../core/models/api-contracts';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import {
  HmsFilterChipsComponent,
  type HmsFilterChip,
} from '../../../shared/components/hms-filter-chips/hms-filter-chips.component';
import { HmsTableLoadingBodyComponent } from '../../../shared/components/hms-table-loading-body/hms-table-loading-body.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';
import { showCrudPaginator } from '../../../shared/utils/crud-page.state';

@Component({
  selector: 'app-pharmacy-suppliers-page',
  imports: [
    FormsModule,
    SurfacePanelComponent,
    HmsCrudEmptyStateComponent,
    HmsFilterChipsComponent,
    HmsTableLoadingBodyComponent,
    TableModule,
    MessageModule,
    ButtonModule,
    DialogModule,
    InputTextModule,
    ToggleSwitchModule,
    TagModule,
  ],
  templateUrl: './suppliers.page.html',
  styles: `
    .sup-address {
      max-width: 260px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `,
})
export class PharmacySuppliersPage implements OnInit {
  private readonly api = inject(PharmacyApiService);
  private readonly confirm = inject(ConfirmationService);
  private readonly messages = inject(MessageService);
  private readonly cdr = inject(ChangeDetectorRef);

  rows: PhrmySupplier[] = [];
  totalCount = 0;
  loading = false;
  searchInput = '';
  appliedSearch = '';
  activeOnly = false;
  first = 0;
  allCount: number | null = null;
  activeCount: number | null = null;
  tried = false;
  readonly pageSize = 20;
  tablePageSize = this.pageSize;

  get showPaginator(): boolean {
    return showCrudPaginator(this.totalCount, this.tablePageSize);
  }

  get hasActiveFilter(): boolean {
    return this.appliedSearch.length > 0 || this.activeOnly;
  }

  get chips(): HmsFilterChip<string>[] {
    return [
      { label: 'All', value: 'all', count: this.allCount },
      { label: 'Active', value: 'active', count: this.activeCount },
    ];
  }

  get countText(): string {
    if (this.loading && this.totalCount === 0) return 'Loading…';
    return `${this.totalCount.toLocaleString()} ${this.totalCount === 1 ? 'supplier' : 'suppliers'}`;
  }

  ngOnInit(): void {
    this.loadChipCounts();
  }

  reload(): void {
    this.first = 0;
    this.onLazyLoad({ first: 0, rows: this.tablePageSize });
    this.loadChipCounts();
  }

  onChip(value: unknown): void {
    this.activeOnly = value === 'active';
    this.first = 0;
    this.onLazyLoad({ first: 0, rows: this.tablePageSize });
  }

  clearFilters(): void {
    this.searchInput = '';
    this.activeOnly = false;
    this.reload();
  }

  private loadChipCounts(): void {
    const search = this.searchInput.trim() || undefined;
    this.api
      .getSuppliers({ page: 1, pageSize: 1, search })
      .pipe(catchError(() => of(null)))
      .subscribe((res) => {
        this.allCount = res?.totalCount ?? null;
        this.cdr.markForCheck();
      });
    this.api
      .getSuppliers({ page: 1, pageSize: 1, search, activeOnly: true })
      .pipe(catchError(() => of(null)))
      .subscribe((res) => {
        this.activeCount = res?.totalCount ?? null;
        this.cdr.markForCheck();
      });
  }

  dialogOpen = false;
  saving = false;
  editing: PhrmySupplier | null = null;
  form: PhrmySupplierRequest = this.emptyForm();

  onLazyLoad(event: TableLazyLoadEvent): void {
    const rows = event.rows ?? this.pageSize;
    this.tablePageSize = rows;
    this.first = event.first ?? 0;
    const page = Math.floor(this.first / rows) + 1;
    this.appliedSearch = this.searchInput.trim();
    this.loading = true;
    this.api
      .getSuppliers({
        page,
        pageSize: rows,
        search: this.appliedSearch || undefined,
        activeOnly: this.activeOnly || undefined,
      })
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (res) => {
          this.rows = res.items;
          this.totalCount = res.totalCount;
          if (this.activeOnly) this.activeCount = res.totalCount;
          else this.allCount = res.totalCount;
          this.cdr.markForCheck();
        },
        error: () =>
          this.messages.add({ severity: 'error', summary: 'Suppliers', detail: 'Could not load suppliers.' }),
      });
  }

  openCreate(): void {
    this.editing = null;
    this.form = this.emptyForm();
    this.tried = false;
    this.dialogOpen = true;
  }

  openEdit(row: PhrmySupplier): void {
    this.editing = row;
    this.form = {
      code: row.code,
      name: row.name,
      phone: row.phone,
      email: row.email,
      address: row.address,
      isActive: row.isActive,
    };
    this.tried = false;
    this.dialogOpen = true;
  }

  save(): void {
    this.tried = true;
    if (!this.form.code.trim() || !this.form.name.trim()) return;
    this.saving = true;
    const req$ = this.editing
      ? this.api.updateSupplier(this.editing.id, this.form)
      : this.api.createSupplier(this.form);
    req$.pipe(finalize(() => (this.saving = false))).subscribe({
      next: () => {
        this.dialogOpen = false;
        this.messages.add({ severity: 'success', summary: 'Suppliers', detail: 'Saved.' });
        this.reload();
      },
      error: (err) =>
        this.messages.add({
          severity: 'error',
          summary: 'Suppliers',
          detail: err?.error?.message ?? 'Save failed.',
        }),
    });
  }

  remove(row: PhrmySupplier): void {
    this.confirm.confirm({
      header: 'Delete supplier?',
      message: `Delete supplier <strong>${this.escapeHtml(row.name)}</strong>? Past purchases and receipts keep their history.`,
      icon: 'pi pi-trash',
      acceptLabel: 'Delete supplier',
      rejectLabel: 'Cancel',
      acceptButtonStyleClass: 'p-button-danger',
      rejectButtonStyleClass: 'p-button-text',
      accept: () =>
        this.api.deleteSupplier(row.id).subscribe({
          next: () => {
            this.messages.add({ severity: 'success', summary: 'Suppliers', detail: 'Deleted.' });
            this.reload();
          },
          error: (err) =>
            this.messages.add({
              severity: 'error',
              summary: 'Suppliers',
              detail: err?.error?.message ?? 'Delete failed.',
            }),
        }),
    });
  }

  private escapeHtml(value: string): string {
    return value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  }

  private emptyForm(): PhrmySupplierRequest {
    return { code: '', name: '', phone: null, email: null, address: null, isActive: true };
  }
}
