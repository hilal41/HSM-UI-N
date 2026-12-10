import { ChangeDetectorRef, Component, OnDestroy, ViewChild, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { Table, TableLazyLoadEvent, TableModule } from 'primeng/table';
import { finalize } from 'rxjs';
import { ServiceCategoriesApiService } from '../../../core/api/service-categories-api.service';
import type { ServiceCategory } from '../../../core/models/api-contracts';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import {
  HmsFilterChipsComponent,
  type HmsFilterChip,
} from '../../../shared/components/hms-filter-chips/hms-filter-chips.component';
import { HmsTableLoadingBodyComponent } from '../../../shared/components/hms-table-loading-body/hms-table-loading-body.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';
import { showCrudPaginator } from '../../../shared/utils/crud-page.state';
import { HmsDatePipe } from '../../../shared/pipes/hms-date.pipe';

@Component({
  selector: 'app-service-categories-page',
  imports: [
    HmsDatePipe,
    FormsModule,
    SurfacePanelComponent,
    HmsCrudEmptyStateComponent,
    HmsTableLoadingBodyComponent,
    HmsFilterChipsComponent,
    TableModule,
    MessageModule,
    ButtonModule,
    DialogModule,
    InputTextModule,
  ],
  templateUrl: './service-categories.page.html',
})
export class ServiceCategoriesPage implements OnDestroy {
  private readonly api = inject(ServiceCategoriesApiService);
  private readonly confirm = inject(ConfirmationService);
  private readonly messages = inject(MessageService);
  private readonly cdr = inject(ChangeDetectorRef);

  @ViewChild('table') private table?: Table;

  search = '';
  private firstRow = 0;
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  rows: ServiceCategory[] = [];
  totalCount = 0;
  loading = false;
  errorMessage: string | null = null;
  readonly pageSize = 20;
  tablePageSize = this.pageSize;

  get showPaginator(): boolean {
    return showCrudPaginator(this.totalCount, this.tablePageSize);
  }

  get chips(): HmsFilterChip<string>[] {
    return [{ label: 'All', value: 'all', count: this.loading || this.search.trim() ? null : this.totalCount }];
  }

  get noMatchTitle(): string {
    return `No categories match “${this.search.trim()}”`;
  }

  get countText(): string {
    if (this.loading && !this.rows.length) return '';
    const total = this.totalCount;
    if (this.search.trim()) return `${total.toLocaleString()} match`;
    if (total > this.rows.length) {
      return `Showing ${this.firstRow + 1}–${this.firstRow + this.rows.length} of ${total.toLocaleString()}`;
    }
    return `${total.toLocaleString()} ${total === 1 ? 'category' : 'categories'}`;
  }

  ngOnDestroy(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
  }

  onSearchChange(value: string): void {
    this.search = value ?? '';
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.resetTable(), 300);
  }

  clearSearch(): void {
    this.search = '';
    this.resetTable();
  }

  private resetTable(): void {
    if (this.table) {
      this.table.first = 0;
      this.table.reset();
    } else {
      this.reloadTable();
    }
  }

  dialogOpen = false;
  saving = false;
  editingId: number | null = null;
  formCode = '';
  formName = '';

  onLazyLoad(event: TableLazyLoadEvent): void {
    const rows = event.rows ?? this.pageSize;
    this.tablePageSize = rows;
    const first = event.first ?? 0;
    const page = Math.floor(first / rows) + 1;
    this.firstRow = first;
    this.loading = true;
    this.errorMessage = null;
    this.api
      .getPaged({ page, pageSize: rows, search: this.search.trim() || undefined })
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (res) => {
          this.rows = res.items;
          this.totalCount = res.totalCount;
          this.cdr.markForCheck();
        },
        error: () => {
          this.errorMessage = 'Unable to load service categories.';
          this.cdr.markForCheck();
        },
      });
  }

  reloadTable(): void {
    this.loading = true;
    this.firstRow = 0;
    this.api
      .getPaged({ page: 1, pageSize: this.pageSize, search: this.search.trim() || undefined })
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (res) => {
          this.rows = res.items;
          this.totalCount = res.totalCount;
          this.cdr.markForCheck();
        },
        error: () => this.cdr.markForCheck(),
      });
  }

  openCreate(): void {
    this.editingId = null;
    this.formCode = '';
    this.formName = '';
    this.dialogOpen = true;
  }

  openEdit(row: ServiceCategory): void {
    this.editingId = row.id;
    this.formCode = row.code;
    this.formName = row.name;
    this.dialogOpen = true;
  }

  closeDialog(): void {
    this.dialogOpen = false;
  }

  save(): void {
    if (!this.formCode.trim() || !this.formName.trim()) {
      this.messages.add({ severity: 'warn', summary: 'Validation', detail: 'Code and name are required.' });
      return;
    }
    this.saving = true;
    if (this.editingId == null) {
      this.api
        .create({ code: this.formCode.trim(), name: this.formName.trim() })
        .pipe(finalize(() => (this.saving = false)))
        .subscribe({
          next: () => {
            this.messages.add({ severity: 'success', summary: 'Created', detail: 'Category saved.' });
            this.closeDialog();
            this.reloadTable();
          },
          error: (err: { error?: { message?: string } }) => {
            this.messages.add({
              severity: 'error',
              summary: 'Error',
              detail: err?.error?.message ?? 'Create failed.',
            });
          },
        });
    } else {
      this.api
        .update(this.editingId, { code: this.formCode.trim(), name: this.formName.trim() })
        .pipe(finalize(() => (this.saving = false)))
        .subscribe({
          next: () => {
            this.messages.add({ severity: 'success', summary: 'Updated', detail: 'Category saved.' });
            this.closeDialog();
            this.reloadTable();
          },
          error: (err: { error?: { message?: string } }) => {
            this.messages.add({
              severity: 'error',
              summary: 'Error',
              detail: err?.error?.message ?? 'Update failed.',
            });
          },
        });
    }
  }

  confirmDelete(row: ServiceCategory): void {
    this.confirm.confirm({
      message: `<b>${escapeHtml(row.name)}</b> will be removed from the service catalog. This can't be undone.`,
      header: 'Delete category?',
      icon: 'pi pi-trash',
      acceptLabel: 'Delete category',
      rejectLabel: 'Cancel',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => {
        this.api.delete(row.id).subscribe({
          next: () => {
            this.messages.add({ severity: 'success', summary: 'Deleted', detail: 'Category removed.' });
            this.reloadTable();
          },
          error: () => {
            this.messages.add({ severity: 'error', summary: 'Error', detail: 'Delete failed.' });
          },
        });
      },
    });
  }
}

function escapeHtml(v: string): string {
  const map: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(v ?? '').replace(/[&<>"']/g, (c) => map[c] ?? c);
}
