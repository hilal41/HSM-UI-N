import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { finalize } from 'rxjs';
import { LabTestsApiService } from '../../../core/api/lab-tests-api.service';
import type { LabTestCategory } from '../../../core/models/api-contracts';
import { ensureArray } from '../../../shared/utils/ensure-array';
import { HmsFilterChipsComponent, type HmsFilterChip } from '../../../shared/components/hms-filter-chips/hms-filter-chips.component';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import { HmsTableLoadingBodyComponent } from '../../../shared/components/hms-table-loading-body/hms-table-loading-body.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';

@Component({
  selector: 'app-lab-categories-page',
  imports: [
    FormsModule,
    SurfacePanelComponent,
    HmsCrudEmptyStateComponent,
    HmsTableLoadingBodyComponent,
    TableModule,
    MessageModule,
    ButtonModule,
    DialogModule,
    InputTextModule,
    InputNumberModule,
    ToggleSwitchModule,
    TagModule,
    HmsFilterChipsComponent,
  ],
  templateUrl: './lab-categories.page.html',
})
export class LabCategoriesPage {
  private readonly api = inject(LabTestsApiService);
  private readonly confirm = inject(ConfirmationService);
  private readonly messages = inject(MessageService);
  private readonly cdr = inject(ChangeDetectorRef);

  rows: LabTestCategory[] = [];
  loading = false;
  dialogOpen = false;
  saving = false;
  editing: LabTestCategory | null = null;
  formCode = '';
  formName = '';
  formSortOrder = 0;
  formIsActive = true;
  submitted = false;

  search = '';
  statusFilter: 'all' | 'active' | 'inactive' = 'all';
  /** Tests per category id; null when the full test catalog could not be counted. */
  private testCounts: Map<number, number> | null = null;

  constructor() {
    this.load();
  }

  get statusChips(): HmsFilterChip<'all' | 'active' | 'inactive'>[] {
    const active = this.rows.filter((r) => r.isActive).length;
    return [
      { label: 'All', value: 'all', count: this.rows.length },
      { label: 'Active', value: 'active', count: active },
      { label: 'Inactive', value: 'inactive', count: this.rows.length - active },
    ];
  }

  get filteredRows(): LabTestCategory[] {
    const q = this.search.trim().toLowerCase();
    return this.rows.filter((r) => {
      if (this.statusFilter === 'active' && !r.isActive) return false;
      if (this.statusFilter === 'inactive' && r.isActive) return false;
      return !q || r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q);
    });
  }

  get countText(): string {
    const n = this.filteredRows.length;
    const total = this.rows.length;
    return n === total ? `${n} categor${n === 1 ? 'y' : 'ies'}` : `${n} of ${total} categories`;
  }

  testCount(categoryId: number): number | null {
    return this.testCounts ? (this.testCounts.get(categoryId) ?? 0) : null;
  }

  clearFilters(): void {
    this.search = '';
    this.statusFilter = 'all';
  }

  private loadTestCounts(): void {
    this.api.getPaged({ page: 1, pageSize: 500 }).subscribe({
      next: (res) => {
        const items = ensureArray(res?.items);
        // Only show counts when the whole catalog came back in one page.
        if (res?.totalCount != null && res.totalCount > items.length) {
          this.testCounts = null;
        } else {
          const map = new Map<number, number>();
          for (const t of items) {
            if (t.categoryId != null) map.set(t.categoryId, (map.get(t.categoryId) ?? 0) + 1);
          }
          this.testCounts = map;
        }
        this.cdr.markForCheck();
      },
      error: () => (this.testCounts = null),
    });
  }

  load(): void {
    this.loadTestCounts();
    this.loading = true;
    this.api
      .getCategories()
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (items) => {
          this.rows = ensureArray(items);
          this.cdr.markForCheck();
        },
        error: () =>
          this.messages.add({ severity: 'error', summary: 'Categories', detail: 'Could not load categories.' }),
      });
  }

  openCreate(): void {
    this.editing = null;
    this.formCode = '';
    this.formName = '';
    this.formSortOrder = this.rows.length + 1;
    this.formIsActive = true;
    this.submitted = false;
    this.dialogOpen = true;
  }

  openEdit(row: LabTestCategory): void {
    this.editing = row;
    this.formCode = row.code;
    this.formName = row.name;
    this.formSortOrder = row.sortOrder;
    this.formIsActive = row.isActive;
    this.submitted = false;
    this.dialogOpen = true;
  }

  save(): void {
    this.submitted = true;
    if (!this.formCode.trim() || !this.formName.trim()) return;
    this.saving = true;
    const body = {
      code: this.formCode.trim(),
      name: this.formName.trim(),
      sortOrder: this.formSortOrder,
      isActive: this.formIsActive,
    };
    const req = this.editing ? this.api.updateCategory(this.editing.id, body) : this.api.createCategory(body);
    req.pipe(finalize(() => (this.saving = false))).subscribe({
      next: () => {
        this.dialogOpen = false;
        this.load();
        this.messages.add({ severity: 'success', summary: 'Saved', detail: 'Category saved.' });
      },
      error: (err: { error?: { message?: string } }) =>
        this.messages.add({ severity: 'error', summary: 'Save failed', detail: err?.error?.message ?? 'Failed.' }),
    });
  }

  confirmDelete(row: LabTestCategory): void {
    this.confirm.confirm({
      message: `Delete category <b>${escapeHtml(row.name)}</b>? This cannot be undone.`,
      header: 'Delete category?',
      icon: 'pi pi-trash',
      acceptLabel: 'Delete category',
      rejectLabel: 'Cancel',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => {
        this.dialogOpen = false;
        this.api.deleteCategory(row.id).subscribe({
          next: () => {
            this.load();
            this.messages.add({ severity: 'success', summary: 'Deleted', detail: 'Category removed.' });
          },
          error: (err: { error?: { message?: string } }) =>
            this.messages.add({ severity: 'error', summary: 'Delete failed', detail: err?.error?.message ?? 'Failed.' }),
        });
      },
    });
  }
}

function escapeHtml(v: string): string {
  return v.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}
