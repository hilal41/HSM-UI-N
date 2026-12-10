import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { catchError, finalize, of } from 'rxjs';
import { HrApiService } from '../../../core/api/hr-api.service';
import type { HrDepartment } from '../../../core/models/api-contracts';
import { MenuPermissionService } from '../../../core/services/menu-permission.service';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import {
  HmsFilterChipsComponent,
  type HmsFilterChip,
} from '../../../shared/components/hms-filter-chips/hms-filter-chips.component';
import { HmsTableLoadingBodyComponent } from '../../../shared/components/hms-table-loading-body/hms-table-loading-body.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';
import { showCrudPaginator } from '../../../shared/utils/crud-page.state';

type DeptStatusFilter = 'all' | 'Active' | 'Inactive';

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

@Component({
  selector: 'app-hr-departments-page',
  imports: [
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
    TextareaModule,
    SelectModule,
  ],
  templateUrl: './departments.page.html',
})
export class HrDepartmentsPage implements OnInit {
  private readonly api = inject(HrApiService);
  private readonly confirm = inject(ConfirmationService);
  private readonly messages = inject(MessageService);
  readonly menuPerms = inject(MenuPermissionService);

  rows: HrDepartment[] = [];
  loading = false;
  saving = false;
  errorMessage: string | null = null;

  /** Staff count per HR department id (staff summary report); null when unavailable. */
  staffCounts: Map<number, number> | null = null;

  search = '';
  statusFilter: DeptStatusFilter = 'all';

  get filteredRows(): HrDepartment[] {
    const q = this.search.trim().toLowerCase();
    return this.rows.filter((r) => {
      if (this.statusFilter !== 'all' && r.status !== this.statusFilter) return false;
      if (!q) return true;
      return (
        r.departmentCode.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        (r.description ?? '').toLowerCase().includes(q)
      );
    });
  }

  get statusChips(): HmsFilterChip<DeptStatusFilter>[] {
    const active = this.rows.filter((r) => r.status === 'Active').length;
    return [
      { label: 'All', value: 'all', count: this.rows.length },
      { label: 'Active', value: 'Active', count: active },
      { label: 'Inactive', value: 'Inactive', count: this.rows.length - active },
    ];
  }

  get countText(): string {
    const n = this.filteredRows.length;
    return `${n} department${n === 1 ? '' : 's'}`;
  }

  get hasFilters(): boolean {
    return this.search.trim() !== '' || this.statusFilter !== 'all';
  }

  get showPaginator(): boolean {
    return showCrudPaginator(this.filteredRows.length, 10);
  }

  dialogOpen = false;
  editingId: number | null = null;
  formCode = '';
  formName = '';
  formDescription = '';
  formStatus = 'Active';

  readonly statusOptions = [
    { label: 'Active', value: 'Active' },
    { label: 'Inactive', value: 'Inactive' },
  ];

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.errorMessage = null;
    this.api
      .getDepartments()
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (data) => (this.rows = data),
        error: () => (this.errorMessage = 'Unable to load HR departments.'),
      });
    this.api
      .getStaffSummary()
      .pipe(catchError(() => of(null)))
      .subscribe((summary) => {
        if (!summary) {
          this.staffCounts = null;
          return;
        }
        const map = new Map<number, number>();
        for (const d of summary.byDepartment ?? []) {
          if (d.departmentId != null) map.set(d.departmentId, d.count);
        }
        this.staffCounts = map;
      });
  }

  staffCount(row: HrDepartment): number | null {
    return this.staffCounts ? (this.staffCounts.get(row.id) ?? 0) : null;
  }

  clearFilters(): void {
    this.search = '';
    this.statusFilter = 'all';
  }

  openCreate(): void {
    this.editingId = null;
    this.formCode = '';
    this.formName = '';
    this.formDescription = '';
    this.formStatus = 'Active';
    this.dialogOpen = true;
  }

  openEdit(row: HrDepartment): void {
    this.editingId = row.id;
    this.formCode = row.departmentCode;
    this.formName = row.name;
    this.formDescription = row.description ?? '';
    this.formStatus = row.status;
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
    const body = {
      departmentCode: this.formCode.trim(),
      name: this.formName.trim(),
      description: this.formDescription.trim() || null,
      status: this.formStatus,
    };
    const req =
      this.editingId == null
        ? this.api.createDepartment(body)
        : this.api.updateDepartment(this.editingId, body);
    req.pipe(finalize(() => (this.saving = false))).subscribe({
      next: () => {
        this.messages.add({
          severity: 'success',
          summary: 'Saved',
          detail: 'HR department saved.',
        });
        this.closeDialog();
        this.load();
      },
      error: (err: { error?: { message?: string } }) => {
        this.messages.add({
          severity: 'error',
          summary: 'Error',
          detail: err?.error?.message ?? 'Save failed.',
        });
      },
    });
  }

  confirmDelete(row: HrDepartment): void {
    this.confirm.confirm({
      message: `Delete HR department <b>${escapeHtml(row.name)}</b> (${escapeHtml(row.departmentCode)})? This can't be undone.`,
      header: 'Delete department?',
      icon: 'pi pi-trash',
      acceptLabel: 'Delete department',
      rejectLabel: 'Cancel',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => {
        this.api.deleteDepartment(row.id).subscribe({
          next: () => {
            this.messages.add({ severity: 'success', summary: 'Deleted', detail: 'Department removed.' });
            this.load();
          },
          error: () => {
            this.messages.add({ severity: 'error', summary: 'Error', detail: 'Delete failed.' });
          },
        });
      },
    });
  }
}
