import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { finalize, forkJoin, map, of, switchMap } from 'rxjs';
import { HrApiService } from '../../../core/api/hr-api.service';
import type { HrDepartment, StaffProfile } from '../../../core/models/api-contracts';
import { MenuPermissionService } from '../../../core/services/menu-permission.service';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import {
  HmsFilterChipsComponent,
  type HmsFilterChip,
} from '../../../shared/components/hms-filter-chips/hms-filter-chips.component';
import { HmsTableLoadingBodyComponent } from '../../../shared/components/hms-table-loading-body/hms-table-loading-body.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';
import { apiErrorMessage, showCrudPaginator } from '../../../shared/utils/crud-page.state';
import { downloadCsv } from '../../reports/csv-export.util';

type StaffStatusFilter = 'all' | 'Active' | 'OnLeave' | 'Terminated';

/** API caps page size at 100; the registry is loaded in full so search/filters cover every profile. */
const STAFF_FETCH_PAGE = 100;

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

@Component({
  selector: 'app-hr-staff-page',
  imports: [
    DatePipe,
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
    DatePickerModule,
  ],
  templateUrl: './staff.page.html',
})
export class HrStaffPage implements OnInit {
  private readonly api = inject(HrApiService);
  private readonly confirm = inject(ConfirmationService);
  private readonly messages = inject(MessageService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly menuPerms = inject(MenuPermissionService);

  rows: StaffProfile[] = [];
  totalCount = 0;
  loading = false;
  saving = false;
  errorMessage: string | null = null;
  readonly pageSize = 20;
  tablePageSize = this.pageSize;
  first = 0;

  search = '';
  statusFilter: StaffStatusFilter = 'all';

  departmentOptions: { label: string; value: number | null }[] = [{ label: 'None', value: null }];
  userOptions: { label: string; value: number }[] = [];

  dialogOpen = false;
  editingId: number | null = null;
  formUserId: number | null = null;
  formHrDepartmentId: number | null = null;
  formJobTitle = '';
  formHireDate: Date | null = null;
  formEmploymentType = 'FullTime';
  formStatus = 'Active';
  formNotes = '';

  readonly employmentTypeOptions = [
    { label: 'Full time', value: 'FullTime' },
    { label: 'Part time', value: 'PartTime' },
    { label: 'Contract', value: 'Contract' },
  ];

  readonly statusOptions = [
    { label: 'Active', value: 'Active' },
    { label: 'On leave', value: 'OnLeave' },
    { label: 'Terminated', value: 'Terminated' },
  ];

  get filteredRows(): StaffProfile[] {
    const q = this.search.trim().toLowerCase();
    return this.rows.filter((r) => {
      if (this.statusFilter !== 'all' && r.status !== this.statusFilter) return false;
      if (!q) return true;
      return [r.fullName, r.userName, r.email, r.hrDepartmentName, r.jobTitle]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }

  get statusChips(): HmsFilterChip<StaffStatusFilter>[] {
    const count = (s: string) => this.rows.filter((r) => r.status === s).length;
    return [
      { label: 'All', value: 'all', count: this.rows.length },
      { label: 'Active', value: 'Active', count: count('Active') },
      { label: 'On leave', value: 'OnLeave', count: count('OnLeave') },
      { label: 'Terminated', value: 'Terminated', count: count('Terminated') },
    ];
  }

  get countText(): string {
    const n = this.filteredRows.length;
    if (n === 0) return 'No staff';
    const from = Math.min(this.first + 1, n);
    const to = Math.min(this.first + this.tablePageSize, n);
    return `Showing ${from}–${to} of ${n}`;
  }

  get hasFilters(): boolean {
    return this.search.trim() !== '' || this.statusFilter !== 'all';
  }

  get showPaginator(): boolean {
    return showCrudPaginator(this.filteredRows.length, this.tablePageSize);
  }

  ngOnInit(): void {
    this.loadDepartments();
    this.load();
    if (this.route.snapshot.queryParamMap.get('new') === '1') {
      void this.router.navigate([], { queryParams: { new: null }, queryParamsHandling: 'merge', replaceUrl: true });
      if (this.menuPerms.can('hr.staff', 'create')) this.openCreate();
    }
  }

  loadDepartments(): void {
    this.api.getDepartments().subscribe({
      next: (depts: HrDepartment[]) => {
        this.departmentOptions = [
          { label: 'None', value: null },
          ...depts.map((d) => ({ label: d.name, value: d.id })),
        ];
      },
    });
  }

  load(): void {
    this.loading = true;
    this.errorMessage = null;
    this.api
      .getStaff({ page: 1, pageSize: STAFF_FETCH_PAGE })
      .pipe(
        switchMap((first) => {
          const pages = Math.ceil((first.totalCount ?? 0) / STAFF_FETCH_PAGE);
          if (pages <= 1) return of({ items: first.items ?? [], total: first.totalCount ?? 0 });
          const rest = Array.from({ length: pages - 1 }, (_, i) =>
            this.api.getStaff({ page: i + 2, pageSize: STAFF_FETCH_PAGE }),
          );
          return forkJoin(rest).pipe(
            map((more) => ({
              items: [...(first.items ?? []), ...more.flatMap((m) => m.items ?? [])],
              total: first.totalCount ?? 0,
            })),
          );
        }),
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: ({ items, total }) => {
          this.rows = items;
          this.totalCount = total;
          this.first = 0;
          this.cdr.markForCheck();
        },
        error: (err) => {
          this.errorMessage = apiErrorMessage(err, 'Unable to load staff profiles.');
        },
      });
  }

  refresh(): void {
    this.load();
  }

  onPage(event: { first: number; rows: number }): void {
    this.first = event.first;
    this.tablePageSize = event.rows;
  }

  onFilterChange(): void {
    this.first = 0;
  }

  clearFilters(): void {
    this.search = '';
    this.statusFilter = 'all';
    this.first = 0;
  }

  exportCsv(): void {
    const rows = this.filteredRows;
    if (!rows.length) {
      this.messages.add({ severity: 'info', summary: 'Export', detail: 'No staff to export.' });
      return;
    }
    downloadCsv(
      'staff',
      ['Name', 'User account', 'Email', 'Department', 'Designation', 'Employment type', 'Joined', 'Status'],
      rows.map((r) => [
        r.fullName ?? r.userName,
        r.userName,
        r.email,
        r.hrDepartmentName ?? '',
        r.jobTitle ?? '',
        this.employmentLabel(r.employmentType),
        r.hireDate ? r.hireDate.slice(0, 10) : '',
        this.statusLabel(r.status),
      ]),
    );
  }

  openCreate(): void {
    this.editingId = null;
    this.formUserId = null;
    this.formHrDepartmentId = null;
    this.formJobTitle = '';
    this.formHireDate = null;
    this.formEmploymentType = 'FullTime';
    this.formStatus = 'Active';
    this.formNotes = '';
    this.api.getAvailableUsers().subscribe({
      next: (users) => {
        this.userOptions = users.map((u) => ({
          label: u.fullName ? `${u.fullName} (${u.userName})` : u.userName,
          value: u.id,
        }));
        this.dialogOpen = true;
        this.cdr.markForCheck();
      },
      error: () => {
        this.messages.add({ severity: 'error', summary: 'Users', detail: 'Could not load available users.' });
      },
    });
  }

  openEdit(row: StaffProfile): void {
    this.editingId = row.id;
    this.formUserId = row.userId;
    this.formHrDepartmentId = row.hrDepartmentId ?? null;
    this.formJobTitle = row.jobTitle ?? '';
    this.formHireDate = row.hireDate ? new Date(row.hireDate) : null;
    this.formEmploymentType = row.employmentType;
    this.formStatus = row.status;
    this.formNotes = row.notes ?? '';
    this.userOptions = [
      {
        label: row.fullName ? `${row.fullName} (${row.userName})` : row.userName,
        value: row.userId,
      },
    ];
    this.dialogOpen = true;
  }

  get editingName(): string {
    if (this.editingId == null) return '';
    const row = this.rows.find((r) => r.id === this.editingId);
    return row ? (row.fullName ?? row.userName) : '';
  }

  closeDialog(): void {
    this.dialogOpen = false;
  }

  save(): void {
    if (this.editingId == null && !this.formUserId) {
      this.messages.add({ severity: 'warn', summary: 'Validation', detail: 'Select a user.' });
      return;
    }
    this.saving = true;
    const hireDate = this.formHireDate ? this.formHireDate.toISOString() : null;
    const req =
      this.editingId == null
        ? this.api.createStaff({
            userId: this.formUserId!,
            hrDepartmentId: this.formHrDepartmentId,
            jobTitle: this.formJobTitle.trim() || null,
            hireDate,
            employmentType: this.formEmploymentType,
            status: this.formStatus,
            notes: this.formNotes.trim() || null,
          })
        : this.api.updateStaff(this.editingId, {
            hrDepartmentId: this.formHrDepartmentId,
            jobTitle: this.formJobTitle.trim() || null,
            hireDate,
            employmentType: this.formEmploymentType,
            status: this.formStatus,
            notes: this.formNotes.trim() || null,
          });
    req.pipe(finalize(() => (this.saving = false))).subscribe({
      next: () => {
        this.messages.add({ severity: 'success', summary: 'Saved', detail: 'Staff profile saved.' });
        this.closeDialog();
        this.refresh();
      },
      error: (err) => {
        this.messages.add({
          severity: 'error',
          summary: 'Error',
          detail: apiErrorMessage(err, 'Save failed.'),
        });
      },
    });
  }

  confirmDelete(row: StaffProfile): void {
    const name = row.fullName ?? row.userName;
    this.confirm.confirm({
      message: `Remove the staff profile for <b>${escapeHtml(name)}</b>? The linked user account (${escapeHtml(row.userName)}) is not deleted.`,
      header: 'Delete staff profile?',
      icon: 'pi pi-trash',
      acceptLabel: 'Delete staff profile',
      rejectLabel: 'Cancel',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => {
        this.api.deleteStaff(row.id).subscribe({
          next: () => {
            this.messages.add({ severity: 'success', summary: 'Deleted', detail: 'Staff profile removed.' });
            this.refresh();
          },
          error: () => {
            this.messages.add({ severity: 'error', summary: 'Error', detail: 'Delete failed.' });
          },
        });
      },
    });
  }

  statusLabel(status: string): string {
    if (status === 'OnLeave') return 'On leave';
    return status;
  }

  statusSeverity(status: string): 'success' | 'warn' | 'secondary' {
    if (status === 'Active') return 'success';
    if (status === 'OnLeave') return 'warn';
    return 'secondary';
  }

  employmentLabel(type: string): string {
    return this.employmentTypeOptions.find((o) => o.value === type)?.label ?? type;
  }
}
