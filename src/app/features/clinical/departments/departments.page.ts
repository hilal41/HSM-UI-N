import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { finalize } from 'rxjs';
import { ClinicalDepartmentsApiService } from '../../../core/api/clinical-departments-api.service';
import { DoctorsApiService } from '../../../core/api/doctors-api.service';
import type { Department, Doctor } from '../../../core/models/api-contracts';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import {
  HmsFilterChipsComponent,
  type HmsFilterChip,
} from '../../../shared/components/hms-filter-chips/hms-filter-chips.component';
import { HmsTableLoadingBodyComponent } from '../../../shared/components/hms-table-loading-body/hms-table-loading-body.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';
import { showCrudPaginator } from '../../../shared/utils/crud-page.state';

type DepartmentFilter = 'all' | 'active' | 'inactive' | 'beds';

const DOCTOR_LOOKUP_PAGE_SIZE = 500;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

@Component({
  selector: 'app-departments-page',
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
    InputNumberModule,
    TextareaModule,
    SelectModule,
  ],
  templateUrl: './departments.page.html',
})
export class DepartmentsPage implements OnInit {
  private readonly api = inject(ClinicalDepartmentsApiService);
  private readonly doctorsApi = inject(DoctorsApiService);
  private readonly confirm = inject(ConfirmationService);
  private readonly messages = inject(MessageService);

  rows: Department[] = [];
  loading = false;
  saving = false;
  errorMessage: string | null = null;

  search = '';
  filter: DepartmentFilter = 'all';

  /** Doctor lookup (head doctor names + per-department doctor counts). */
  private doctorsById = new Map<number, Doctor>();
  private doctorCountByDept = new Map<number, number>();
  /** True only when every doctor was loaded, so per-department counts are exact. */
  doctorCountsReliable = false;
  doctorOptions: { label: string; value: number }[] = [];

  get filteredRows(): Department[] {
    const q = this.search.trim().toLowerCase();
    return this.rows.filter((r) => {
      if (this.filter === 'active' && r.status !== 'Active') return false;
      if (this.filter === 'inactive' && r.status === 'Active') return false;
      if (this.filter === 'beds' && !((r.totalBeds ?? 0) > 0)) return false;
      if (!q) return true;
      return [r.name, r.departmentCode, r.description, r.branchName, this.headDoctorName(r)].some((v) =>
        (v ?? '').toLowerCase().includes(q),
      );
    });
  }

  get filterChips(): HmsFilterChip<DepartmentFilter>[] {
    const active = this.rows.filter((r) => r.status === 'Active').length;
    return [
      { label: 'All', value: 'all', count: this.rows.length },
      { label: 'Active', value: 'active', count: active },
      { label: 'Inactive', value: 'inactive', count: this.rows.length - active },
      { label: 'With beds', value: 'beds', count: this.rows.filter((r) => (r.totalBeds ?? 0) > 0).length },
    ];
  }

  get countText(): string {
    const n = this.filteredRows.length;
    if (n === this.rows.length) return `${n} department${n === 1 ? '' : 's'}`;
    return `${n} of ${this.rows.length} departments`;
  }

  get hasActiveFilter(): boolean {
    return this.filter !== 'all' || this.search.trim().length > 0;
  }

  get showPaginator(): boolean {
    return showCrudPaginator(this.filteredRows.length, 10);
  }

  /** Head doctor options for the dialog — keeps an unknown saved id selectable. */
  get headDoctorOptions(): { label: string; value: number }[] {
    const id = this.formHeadDoctorId;
    if (id != null && !this.doctorsById.has(id)) {
      return [{ label: `Doctor #${id}`, value: id }, ...this.doctorOptions];
    }
    return this.doctorOptions;
  }

  dialogOpen = false;
  editingId: number | null = null;
  submitted = false;

  formCode = '';
  formName = '';
  formHeadDoctorId: number | null = null;
  formDescription = '';
  formTotalBeds = 0;
  formAvailableBeds = 0;
  formStaffCount = 0;
  formStatus = 'Active';

  readonly statusOptions = [
    { label: 'Active', value: 'Active' },
    { label: 'Inactive', value: 'Inactive' },
  ];

  ngOnInit(): void {
    this.load();
    this.loadDoctors();
  }

  load(): void {
    this.loading = true;
    this.errorMessage = null;
    this.api
      .getAll()
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (data) => (this.rows = data),
        error: () => (this.errorMessage = 'Unable to load departments.'),
      });
  }

  private loadDoctors(): void {
    this.doctorsApi.getPaged({ page: 1, pageSize: DOCTOR_LOOKUP_PAGE_SIZE }).subscribe({
      next: (res) => {
        const items = res.items ?? [];
        this.doctorsById = new Map(items.map((d) => [d.id, d]));
        this.doctorCountByDept = new Map();
        for (const d of items) {
          this.doctorCountByDept.set(d.departmentId, (this.doctorCountByDept.get(d.departmentId) ?? 0) + 1);
        }
        this.doctorCountsReliable = items.length >= res.totalCount;
        this.doctorOptions = items.map((d) => ({
          label: `${d.firstName} ${d.lastName}`.trim() + (d.doctorNumber ? ` · ${d.doctorNumber}` : ''),
          value: d.id,
        }));
      },
      error: () => {
        this.doctorsById = new Map();
        this.doctorCountByDept = new Map();
        this.doctorCountsReliable = false;
        this.doctorOptions = [];
      },
    });
  }

  headDoctorName(row: Department): string | null {
    if (row.headDoctorId == null) return null;
    const d = this.doctorsById.get(row.headDoctorId);
    return d ? `${d.firstName} ${d.lastName}`.trim() : `Doctor #${row.headDoctorId}`;
  }

  doctorCount(row: Department): number | null {
    return this.doctorCountsReliable ? (this.doctorCountByDept.get(row.id) ?? 0) : null;
  }

  clearFilters(): void {
    this.search = '';
    this.filter = 'all';
  }

  openCreate(): void {
    this.editingId = null;
    this.submitted = false;
    this.formCode = '';
    this.formName = '';
    this.formHeadDoctorId = null;
    this.formDescription = '';
    this.formTotalBeds = 0;
    this.formAvailableBeds = 0;
    this.formStaffCount = 0;
    this.formStatus = 'Active';
    this.dialogOpen = true;
  }

  openEdit(row: Department): void {
    this.editingId = row.id;
    this.submitted = false;
    this.formCode = row.departmentCode;
    this.formName = row.name;
    this.formHeadDoctorId = row.headDoctorId ?? null;
    this.formDescription = row.description ?? '';
    this.formTotalBeds = row.totalBeds ?? 0;
    this.formAvailableBeds = row.availableBeds ?? 0;
    this.formStaffCount = row.staffCount ?? 0;
    this.formStatus = row.status;
    this.dialogOpen = true;
  }

  closeDialog(): void {
    this.dialogOpen = false;
  }

  get missingCount(): number {
    return (this.formCode.trim() ? 0 : 1) + (this.formName.trim() ? 0 : 1);
  }

  get footerNote(): string {
    const n = this.submitted ? this.missingCount : 0;
    return n ? `* Required · ${n} field${n === 1 ? ' needs' : 's need'} attention` : '* Required';
  }

  save(): void {
    this.submitted = true;
    if (!this.formCode.trim() || !this.formName.trim()) {
      this.messages.add({ severity: 'warn', summary: 'Validation', detail: 'Code and name are required.' });
      return;
    }
    this.saving = true;
    if (this.editingId == null) {
      this.api
        .create({
          departmentCode: this.formCode.trim(),
          name: this.formName.trim(),
          headDoctorId: this.formHeadDoctorId,
          description: this.formDescription.trim() || null,
          totalBeds: this.formTotalBeds,
          availableBeds: this.formAvailableBeds,
          staffCount: this.formStaffCount,
          status: this.formStatus,
        })
        .pipe(finalize(() => (this.saving = false)))
        .subscribe({
          next: () => {
            this.messages.add({ severity: 'success', summary: 'Created', detail: 'Department saved.' });
            this.closeDialog();
            this.load();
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
        .update(this.editingId, {
          departmentCode: this.formCode.trim(),
          name: this.formName.trim(),
          headDoctorId: this.formHeadDoctorId,
          description: this.formDescription.trim() || null,
          totalBeds: this.formTotalBeds,
          availableBeds: this.formAvailableBeds,
          staffCount: this.formStaffCount,
          status: this.formStatus,
        })
        .pipe(finalize(() => (this.saving = false)))
        .subscribe({
          next: () => {
            this.messages.add({ severity: 'success', summary: 'Updated', detail: 'Department saved.' });
            this.closeDialog();
            this.load();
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

  /** Delete from inside the edit dialog (footer link). */
  deleteFromDialog(): void {
    const row = this.rows.find((r) => r.id === this.editingId);
    if (row) {
      this.confirmDelete(row, true);
    }
  }

  confirmDelete(row: Department, closeDialogOnDelete = false): void {
    this.confirm.confirm({
      message: `<b>${escapeHtml(row.name)}</b> (${escapeHtml(row.departmentCode)}) will be removed. This can't be undone.`,
      header: 'Delete department?',
      icon: 'pi pi-trash',
      acceptLabel: 'Delete department',
      rejectLabel: 'Cancel',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => {
        this.api.delete(row.id).subscribe({
          next: () => {
            this.messages.add({ severity: 'success', summary: 'Deleted', detail: 'Department removed.' });
            if (closeDialogOnDelete) {
              this.closeDialog();
            }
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
