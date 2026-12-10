import { ChangeDetectorRef, Component, inject, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MenuItem, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ChipModule } from 'primeng/chip';
import { DialogModule } from 'primeng/dialog';
import { Menu, MenuModule } from 'primeng/menu';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { MultiSelectModule } from 'primeng/multiselect';
import { SelectModule } from 'primeng/select';
import { Table, TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { PasswordModule } from 'primeng/password';
import { TextareaModule } from 'primeng/textarea';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { TooltipModule } from 'primeng/tooltip';
import { finalize } from 'rxjs';
import { BranchesApiService } from '../../../core/api/branches-api.service';
import { ClinicalDepartmentsApiService } from '../../../core/api/clinical-departments-api.service';
import { RolesApiService } from '../../../core/api/roles-api.service';
import { UsersApiService } from '../../../core/api/users-api.service';
import type {
  Department,
  Role,
  UpdateUserRequest,
  User,
  UserDetail,
} from '../../../core/models/api-contracts';
import { MenuPermissionService } from '../../../core/services/menu-permission.service';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import { HmsTableLoadingBodyComponent } from '../../../shared/components/hms-table-loading-body/hms-table-loading-body.component';
import { HmsBlockSkeletonComponent } from '../../../shared/components/hms-block-skeleton/hms-block-skeleton.component';
import {
  HmsFilterChip,
  HmsFilterChipsComponent,
} from '../../../shared/components/hms-filter-chips/hms-filter-chips.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';
import { LANGUAGE_OPTIONS } from '../../../shared/utils/hospital-profile.utils';
import { showCrudPaginator } from '../../../shared/utils/crud-page.state';
import { HmsDatePipe } from '../../../shared/pipes/hms-date.pipe';

@Component({
  selector: 'app-users-page',
  imports: [
    HmsDatePipe,
    FormsModule,
    SurfacePanelComponent,
    HmsCrudEmptyStateComponent,
    HmsTableLoadingBodyComponent,
    HmsBlockSkeletonComponent,
    TableModule,
    TagModule,
    MessageModule,
    ButtonModule,
    DialogModule,
    InputTextModule,
    TextareaModule,
    SelectModule,
    MultiSelectModule,
    ToggleSwitchModule,
    PasswordModule,
    ChipModule,
    MenuModule,
    TooltipModule,
    HmsFilterChipsComponent,
  ],
  templateUrl: './users.page.html',
  styleUrl: './users.page.scss',
})
export class UsersPage {
  private readonly api = inject(UsersApiService);
  private readonly rolesApi = inject(RolesApiService);
  private readonly departmentsApi = inject(ClinicalDepartmentsApiService);
  private readonly branchesApi = inject(BranchesApiService);
  private readonly confirm = inject(ConfirmationService);
  private readonly messages = inject(MessageService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly session = inject(AuthSessionService);
  readonly menuPerms = inject(MenuPermissionService);

  rows: User[] = [];
  totalCount = 0;
  loading = false;
  errorMessage: string | null = null;
  readonly pageSize = 20;
  tablePageSize = this.pageSize;

  get showPaginator(): boolean {
    return showCrudPaginator(this.totalCount, this.tablePageSize);
  }

  @ViewChild('dt') private table?: Table;
  @ViewChild('rowMenu') private rowMenu?: Menu;

  tableFirst = 0;
  search = '';
  statusFilter: 'all' | 'active' | 'inactive' = 'all';
  activeCount: number | null = null;
  inactiveCount: number | null = null;
  rowMenuItems: MenuItem[] = [];

  get statusChips(): HmsFilterChip<'all' | 'active' | 'inactive'>[] {
    const all =
      this.activeCount != null && this.inactiveCount != null
        ? this.activeCount + this.inactiveCount
        : null;
    return [
      { label: 'All', value: 'all', count: all },
      { label: 'Active', value: 'active', count: this.activeCount },
      { label: 'Inactive', value: 'inactive', count: this.inactiveCount },
    ];
  }

  private get isActiveQuery(): boolean | undefined {
    if (this.statusFilter === 'active') return true;
    if (this.statusFilter === 'inactive') return false;
    return undefined;
  }

  onStatusFilter(value: 'all' | 'active' | 'inactive' | null | undefined): void {
    this.statusFilter = value ?? 'all';
    this.tableFirst = 0;
    if (this.table) this.table.reset();
    else this.reloadTable();
  }

  /** Status chip counts come from the API (pageSize 1 → totalCount). */
  loadCounts(): void {
    this.api.getPaged({ isActive: true, page: 1, pageSize: 1 }).subscribe({
      next: (res) => {
        this.activeCount = res.totalCount;
        this.cdr.markForCheck();
      },
      error: () => (this.activeCount = null),
    });
    this.api.getPaged({ isActive: false, page: 1, pageSize: 1 }).subscribe({
      next: (res) => {
        this.inactiveCount = res.totalCount;
        this.cdr.markForCheck();
      },
      error: () => (this.inactiveCount = null),
    });
  }

  private visibleCache: { key: unknown[]; rows: User[] } | null = null;

  /** Search narrows the loaded page (the Users API has no text search). */
  get visibleRows(): User[] {
    const key = [this.rows, this.search];
    const c = this.visibleCache;
    if (c && c.key.every((k, i) => k === key[i])) return c.rows;
    const q = this.search.trim().toLowerCase();
    const rows = !q
      ? this.rows
      : this.rows.filter((u) =>
          [u.userName, u.email, u.firstName, u.lastName, u.roleName, u.employeeNumber, u.jobTitle]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(q)),
        );
    this.visibleCache = { key, rows };
    return rows;
  }

  get countText(): string {
    if (this.search.trim()) {
      const n = this.visibleRows.length;
      return n + ' match' + (n === 1 ? '' : 'es') + ' on this page';
    }
    if (this.totalCount === 0) return '0 users';
    const from = this.tableFirst + 1;
    const to = Math.min(this.tableFirst + this.rows.length, this.totalCount);
    return 'Showing ' + from + '–' + to + ' of ' + this.totalCount.toLocaleString();
  }

  get hasActiveFilter(): boolean {
    return this.search.trim().length > 0 || this.statusFilter !== 'all';
  }

  clearFilters(): void {
    this.search = '';
    if (this.statusFilter !== 'all') this.onStatusFilter('all');
  }

  displayName(row: User): string {
    const full = [row.firstName, row.lastName].filter((v) => !!v?.trim()).join(' ');
    return full || row.userName;
  }

  openRowMenu(event: Event, row: User): void {
    const canEdit = this.menuPerms.can('admin.users', 'edit');
    this.rowMenuItems = [
      { label: 'View detail', icon: 'pi pi-eye', command: () => this.openUserDetail(row) },
      ...(canEdit
        ? [
            { label: 'Change role', icon: 'pi pi-shield', command: () => this.openRoleDialog(row) },
            { label: 'Departments', icon: 'pi pi-building', command: () => this.openDeptDialog(row) },
            { label: 'Branch access', icon: 'pi pi-sitemap', command: () => this.openBranchDialog(row) },
          ]
        : []),
    ];
    this.rowMenu?.toggle(event);
  }

  roleOptions: { label: string; value: number }[] = [];
  departmentOptions: { label: string; value: number }[] = [];
  branchOptions: { label: string; value: number }[] = [];

  dialogOpen = false;
  roleDialogOpen = false;
  deptDialogOpen = false;
  branchDialogOpen = false;
  detailDialogOpen = false;
  detailLoading = false;
  userDetail: UserDetail | null = null;
  saving = false;

  editingId: number | null = null;
  adminUserId: number | null = null;

  formUserName = '';
  formEmail = '';
  formPassword = '';
  formFirstName = '';
  formLastName = '';
  formPhone = '';
  formAddress = '';
  formJobTitle = '';
  formEmployeeNumber = '';
  formLanguage: string | null = 'en';
  formProfilePictureBase64: string | null = null;
  formLastLoginAt: string | null = null;
  formLastPasswordChangeAt: string | null = null;
  formIsActive = true;
  formRoleId: number | null = null;
  formCreateBranchIds: number[] = [];
  formCreateDefaultBranchId: number | null = null;
  formBranchAccessMode = 'AllBranches';
  dialogBranchAccessMode = 'AllBranches';

  readonly languageOptions = LANGUAGE_OPTIONS;

  readonly branchAccessModeOptions = [
    { label: 'All branches — access every active branch', value: 'AllBranches' },
    { label: 'Assigned only — restricted to listed branches', value: 'AssignedOnly' },
  ];

  assignRoleId: number | null = null;
  selectedDeptIds: number[] = [];
  selectedBranchIds: number[] = [];
  defaultBranchId: number | null = null;

  constructor() {
    this.rolesApi.getForAssignment().subscribe({
      next: (roles: Role[]) =>
        (this.roleOptions = roles.map((r) => ({ label: r.name, value: r.id }))),
      error: () => {
        this.rolesApi.getAll().subscribe({
          next: (roles: Role[]) =>
            (this.roleOptions = roles.map((r) => ({ label: r.name, value: r.id }))),
          error: () => {
            this.messages.add({
              severity: 'error',
              summary: 'Roles',
              detail: 'Unable to load roles for assignment.',
            });
          },
        });
      },
    });
    this.departmentsApi.getAll().subscribe({
      next: (list: Department[]) =>
        (this.departmentOptions = list.map((d) => ({ label: d.name, value: d.id }))),
      error: () => {
        this.messages.add({
          severity: 'error',
          summary: 'Departments',
          detail: 'Unable to load departments.',
        });
      },
    });
    this.branchesApi.getMyBranches().subscribe({
      next: (list) =>
        (this.branchOptions = list.map((b) => ({
          label: b.isMain ? `${b.name} (Main)` : b.name,
          value: b.id,
        }))),
      error: () => {
        this.branchesApi.getAll('Active').subscribe({
          next: (list) =>
            (this.branchOptions = list.map((b) => ({
              label: b.isMain ? `${b.name} (Main)` : b.name,
              value: b.id,
            }))),
          error: () => {
            this.messages.add({
              severity: 'error',
              summary: 'Branches',
              detail: 'Unable to load branches.',
            });
          },
        });
      },
    });
  }

  onLazyLoad(event: TableLazyLoadEvent): void {
    const rows = event.rows ?? this.pageSize;
    this.tablePageSize = rows;
    const first = event.first ?? 0;
    this.tableFirst = first;
    const page = Math.floor(first / rows) + 1;
    this.loading = true;
    this.errorMessage = null;
    if (this.activeCount == null && this.inactiveCount == null) this.loadCounts();
    this.api
      .getPaged({ page, pageSize: rows, isActive: this.isActiveQuery })
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (res) => {
          this.rows = res.items;
          this.totalCount = res.totalCount;
          this.cdr.markForCheck();
        },
        error: () => {
          this.errorMessage = 'Unable to load users.';
          this.cdr.markForCheck();
        },
      });
  }

  reloadTable(): void {
    this.loading = true;
    this.tableFirst = 0;
    if (this.table) this.table.first = 0;
    this.loadCounts();
    this.api
      .getPaged({ page: 1, pageSize: this.tablePageSize, isActive: this.isActiveQuery })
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
    if (!this.menuPerms.can('admin.users', 'create')) {
      this.messages.add({
        severity: 'warn',
        summary: 'Permission required',
        detail:
          'Your role does not allow creating users. Edit your role under Administration → Roles and enable Users → New.',
      });
      return;
    }
    this.editingId = null;
    this.formUserName = '';
    this.formEmail = '';
    this.formPassword = '';
    this.formFirstName = '';
    this.formLastName = '';
    this.formPhone = '';
    this.formAddress = '';
    this.formJobTitle = '';
    this.formEmployeeNumber = '';
    this.formLanguage = 'en';
    this.formProfilePictureBase64 = null;
    this.formLastLoginAt = null;
    this.formLastPasswordChangeAt = null;
    this.formIsActive = true;
    this.formRoleId = this.roleOptions[0]?.value ?? null;
    const mainBranch = this.branchOptions.find((b) => b.label.includes('(Main)'));
    this.formCreateBranchIds = mainBranch ? [mainBranch.value] : this.branchOptions.slice(0, 1).map((b) => b.value);
    this.formCreateDefaultBranchId = this.formCreateBranchIds[0] ?? null;
    this.formBranchAccessMode = 'AllBranches';
    this.dialogOpen = true;
  }

  openEdit(row: User): void {
    this.editingId = row.id;
    this.formUserName = row.userName;
    this.formEmail = row.email;
    this.formPassword = '';
    this.formFirstName = row.firstName ?? '';
    this.formLastName = row.lastName ?? '';
    this.formPhone = row.phone ?? '';
    this.formAddress = row.address ?? '';
    this.formJobTitle = row.jobTitle ?? '';
    this.formEmployeeNumber = row.employeeNumber ?? '';
    this.formLanguage = row.language ?? 'en';
    this.formProfilePictureBase64 = row.profilePictureBase64 ?? row.profilePictureUrl ?? null;
    this.formLastLoginAt = row.lastLoginAt ?? null;
    this.formLastPasswordChangeAt = row.lastPasswordChangeAt ?? null;
    this.formIsActive = row.isActive;
    this.formRoleId = row.roleId ?? null;
    this.formBranchAccessMode = row.branchAccessMode ?? 'AllBranches';
    this.dialogOpen = true;
  }

  onProfilePictureSelected(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      this.messages.add({ severity: 'warn', summary: 'Picture', detail: 'Please select an image file.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      this.formProfilePictureBase64 = typeof reader.result === 'string' ? reader.result : null;
      this.cdr.markForCheck();
    };
    reader.readAsDataURL(file);
  }

  clearProfilePicture(): void {
    this.formProfilePictureBase64 = '';
  }

  closeDialog(): void {
    this.dialogOpen = false;
  }

  saveUser(): void {
    if (!this.formUserName.trim() || !this.formEmail.trim()) {
      this.messages.add({ severity: 'warn', summary: 'Validation', detail: 'Username and email are required.' });
      return;
    }
    if (this.editingId == null && !this.formPassword.trim()) {
      this.messages.add({ severity: 'warn', summary: 'Validation', detail: 'Password is required for new users.' });
      return;
    }
    this.saving = true;
    if (this.editingId == null) {
      this.api
        .create({
          userName: this.formUserName.trim(),
          email: this.formEmail.trim(),
          password: this.formPassword.trim(),
          firstName: this.formFirstName.trim() || null,
          lastName: this.formLastName.trim() || null,
          phone: this.formPhone.trim() || null,
          address: this.formAddress.trim() || null,
          jobTitle: this.formJobTitle.trim() || null,
          employeeNumber: this.formEmployeeNumber.trim() || null,
          language: this.formLanguage || null,
          profilePictureBase64: this.formProfilePictureBase64 || null,
          roleId: this.formRoleId,
          isActive: this.formIsActive,
          branchIds: this.formCreateBranchIds.length ? this.formCreateBranchIds : undefined,
          defaultBranchId: this.formCreateDefaultBranchId,
          branchAccessMode: this.formBranchAccessMode,
        })
        .pipe(finalize(() => (this.saving = false)))
        .subscribe({
          next: () => {
            this.messages.add({ severity: 'success', summary: 'Created', detail: 'User created.' });
            this.closeDialog();
            this.reloadTable();
          },
          error: (err: { error?: unknown; status?: number }) => {
            this.messages.add({
              severity: 'error',
              summary: 'Error',
              detail: this.extractApiError(err, 'Create failed.'),
            });
          },
        });
    } else {
      const body: UpdateUserRequest = {
        userName: this.formUserName.trim(),
        email: this.formEmail.trim(),
        firstName: this.formFirstName.trim() || null,
        lastName: this.formLastName.trim() || null,
        phone: this.formPhone.trim() || null,
        address: this.formAddress.trim() || null,
        jobTitle: this.formJobTitle.trim() || null,
        employeeNumber: this.formEmployeeNumber.trim() || null,
        language: this.formLanguage || null,
        profilePictureBase64: this.formProfilePictureBase64,
        isActive: this.formIsActive,
        roleId: this.formRoleId,
        branchAccessMode: this.formBranchAccessMode,
      };
      if (this.formPassword.trim()) {
        body.password = this.formPassword.trim();
      }
      this.api
        .update(this.editingId, body)
        .pipe(finalize(() => (this.saving = false)))
        .subscribe({
          next: () => {
            this.messages.add({ severity: 'success', summary: 'Updated', detail: 'User updated.' });
            this.closeDialog();
            this.reloadTable();
          },
          error: (err: { error?: unknown }) => {
            this.messages.add({
              severity: 'error',
              summary: 'Error',
              detail: this.extractApiError(err, 'Update failed.'),
            });
          },
        });
    }
  }

  openUserDetail(row: User): void {
    this.userDetail = null;
    this.detailDialogOpen = true;
    this.detailLoading = true;
    this.api
      .getDetail(row.id)
      .pipe(finalize(() => (this.detailLoading = false)))
      .subscribe({
        next: (d) => {
          this.userDetail = d;
          this.cdr.markForCheck();
        },
        error: () => {
          this.messages.add({
            severity: 'error',
            summary: 'Error',
            detail: 'GET /Users/' + row.id + '/detail failed.',
          });
          this.detailDialogOpen = false;
          this.cdr.markForCheck();
        },
      });
  }

  closeUserDetail(): void {
    this.detailDialogOpen = false;
    this.userDetail = null;
  }

  confirmDelete(row: User): void {
    if (!this.canDeleteUser(row)) {
      this.messages.add({
        severity: 'warn',
        summary: 'Cannot delete',
        detail: this.deleteBlockedReason(row),
      });
      return;
    }
    this.confirm.confirm({
      message: `Delete user <b>${this.escapeHtml(this.displayName(row))}</b> (${this.escapeHtml(row.userName)})? They will no longer be able to sign in.`,
      header: 'Delete user?',
      icon: 'pi pi-trash',
      acceptButtonStyleClass: 'p-button-danger',
      acceptLabel: 'Delete user',
      rejectLabel: 'Cancel',
      accept: () => {
        this.api.delete(row.id).subscribe({
          next: () => {
            this.messages.add({ severity: 'success', summary: 'Deleted', detail: 'User removed.' });
            this.reloadTable();
          },
          error: (err: { error?: { message?: string } }) => {
            this.messages.add({
              severity: 'error',
              summary: 'Error',
              detail: err?.error?.message ?? 'Delete failed.',
            });
          },
        });
      },
    });
  }

  canDeleteUser(row: User): boolean {
    if (row.id === this.session.user()?.id) return false;
    if (row.roleName?.trim().toLowerCase() === 'administrator') return false;
    return true;
  }

  deleteBlockedReason(row: User): string {
    if (row.id === this.session.user()?.id) return 'You cannot delete your own account.';
    if (row.roleName?.trim().toLowerCase() === 'administrator') {
      return 'Administrator accounts cannot be deleted.';
    }
    return 'This user cannot be deleted.';
  }

  deleteButtonTitle(row: User): string {
    return this.canDeleteUser(row) ? 'Delete user' : this.deleteBlockedReason(row);
  }

  openRoleDialog(row: User): void {
    this.adminUserId = row.id;
    this.assignRoleId = row.roleId ?? this.roleOptions[0]?.value ?? null;
    this.roleDialogOpen = true;
  }

  saveRole(): void {
    if (this.adminUserId == null || this.assignRoleId == null) return;
    this.saving = true;
    this.api
      .assignRole(this.adminUserId, { roleId: this.assignRoleId })
      .pipe(finalize(() => (this.saving = false)))
      .subscribe({
        next: () => {
          this.messages.add({ severity: 'success', summary: 'Saved', detail: 'Role assigned.' });
          this.roleDialogOpen = false;
          this.reloadTable();
        },
        error: (err: { error?: unknown }) => {
          const msg =
            typeof err?.error === 'string'
              ? err.error
              : (err?.error as { message?: string })?.message ?? 'Assign role failed.';
          this.messages.add({ severity: 'error', summary: 'Error', detail: msg });
        },
      });
  }

  openDeptDialog(row: User): void {
    this.adminUserId = row.id;
    this.selectedDeptIds = [];
    this.deptDialogOpen = true;
    this.api.getDepartments(row.id).subscribe({
      next: (depts) => (this.selectedDeptIds = depts.map((d) => d.id)),
      error: () => {
        this.messages.add({ severity: 'error', summary: 'Error', detail: 'Could not load user departments.' });
        this.deptDialogOpen = false;
      },
    });
  }

  saveDepartments(): void {
    if (this.adminUserId == null) return;
    this.saving = true;
    this.api
      .setDepartments(this.adminUserId, { departmentIds: this.selectedDeptIds })
      .pipe(finalize(() => (this.saving = false)))
      .subscribe({
        next: () => {
          this.messages.add({ severity: 'success', summary: 'Saved', detail: 'Departments updated.' });
          this.deptDialogOpen = false;
        },
        error: () => {
          this.messages.add({ severity: 'error', summary: 'Error', detail: 'Update failed.' });
        },
      });
  }

  openBranchDialog(row: User): void {
    this.adminUserId = row.id;
    this.selectedBranchIds = [];
    this.defaultBranchId = null;
    this.dialogBranchAccessMode = row.branchAccessMode ?? 'AllBranches';
    this.branchDialogOpen = true;
    this.api.getBranches(row.id).subscribe({
      next: (branches) => {
        this.selectedBranchIds = branches.map((b) => b.id);
        this.defaultBranchId = branches.find((b) => b.isDefault)?.id ?? branches[0]?.id ?? null;
      },
      error: () => {
        this.messages.add({ severity: 'error', summary: 'Error', detail: 'Could not load user branches.' });
        this.branchDialogOpen = false;
      },
    });
  }

  get filteredDefaultBranchOptions(): { label: string; value: number }[] {
    return this.branchOptions.filter((o) => this.selectedBranchIds.includes(o.value));
  }

  get filteredCreateDefaultBranchOptions(): { label: string; value: number }[] {
    return this.branchOptions.filter((o) => this.formCreateBranchIds.includes(o.value));
  }

  saveBranches(): void {
    if (this.adminUserId == null) return;
    if (this.dialogBranchAccessMode === 'AssignedOnly' && this.selectedBranchIds.length === 0) {
      this.messages.add({
        severity: 'warn',
        summary: 'Validation',
        detail: 'Assign at least one branch when using "Assigned only" mode, otherwise the user will have no access.',
      });
      return;
    }
    this.saving = true;
    this.api
      .update(this.adminUserId, { branchAccessMode: this.dialogBranchAccessMode })
      .pipe(
        finalize(() => {}),
      )
      .subscribe({
        next: () => {
          this.api
            .setBranches(this.adminUserId!, {
              branchIds: this.selectedBranchIds,
              defaultBranchId: this.defaultBranchId,
            })
            .pipe(finalize(() => (this.saving = false)))
            .subscribe({
              next: () => {
                this.messages.add({ severity: 'success', summary: 'Saved', detail: 'Branch access updated.' });
                this.branchDialogOpen = false;
                this.reloadTable();
              },
              error: (err: { error?: unknown }) => {
                this.messages.add({ severity: 'error', summary: 'Error', detail: this.extractApiError(err, 'Update failed.') });
              },
            });
        },
        error: (err: { error?: unknown }) => {
          this.saving = false;
          this.messages.add({ severity: 'error', summary: 'Error', detail: this.extractApiError(err, 'Update failed.') });
        },
      });
  }

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  private extractApiError(err: { error?: unknown; status?: number }, fallback: string): string {
    const body = err?.error;
    if (typeof body === 'string' && body.trim()) return body;
    if (body && typeof body === 'object') {
      const record = body as { message?: string; title?: string; errors?: Record<string, string[]> };
      if (record.message) return record.message;
      if (record.errors) {
        const first = Object.values(record.errors).flat()[0];
        if (first) return first;
      }
      if (record.title) return record.title;
    }
    if (err?.status === 403) {
      return 'You do not have permission for this action. Check your role has Users → New enabled.';
    }
    return fallback;
  }

}
