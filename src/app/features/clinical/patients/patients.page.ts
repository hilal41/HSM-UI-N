import { DecimalPipe } from '@angular/common';
import { ChangeDetectorRef, Component, DestroyRef, ElementRef, inject, OnInit, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { DrawerModule } from 'primeng/drawer';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { debounceTime, finalize, forkJoin, Subject, type Subscription } from 'rxjs';
import { PatientVisitsApiService } from '../../../core/api/patient-visits-api.service';
import { BloodTypesApiService } from '../../../core/api/blood-types-api.service';
import { PatientsApiService } from '../../../core/api/patients-api.service';
import type {
  BloodTypeOption,
  Patient,
  PatientImportResult,
  PatientVisitRegisterLogItemResponse,
} from '../../../core/models/api-contracts';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { ModuleAccessService } from '../../../core/services/module-access.service';
import { MenuPermissionService } from '../../../core/services/menu-permission.service';
import { PatientLabHistoryDialogComponent } from '../../laboratory/patient-lab-history/patient-lab-history-dialog.component';
import {
  HmsFilterChipsComponent,
  type HmsFilterChip,
} from '../../../shared/components/hms-filter-chips/hms-filter-chips.component';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import { HmsTableLoadingBodyComponent } from '../../../shared/components/hms-table-loading-body/hms-table-loading-body.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';
import {
  caretAfterDigitIndex,
  completedAgeFromIsoDateOfBirth,
  completedAgeYmdFromDate,
  dateOfBirthFromAgeYmdDate,
  digitIndexBeforeCaret,
  digitsOnlyAgeYmd,
  formatAgeYmdAutoFromDigits,
  formatAgeYmdForInput,
  formatLocalDateIso,
  parseAgeYmdFromUserInput,
  parseIsoToLocalDate,
} from '../../../shared/utils/patient-age-dob.util';
import { showCrudPaginator } from '../../../shared/utils/crud-page.state';
import { HmsDatePipe } from '../../../shared/pipes/hms-date.pipe';

type PatientStatusFilter = 'all' | 'Active' | 'Inactive';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

@Component({
  selector: 'app-patients-page',
  imports: [
    HmsDatePipe,
    DecimalPipe,
    FormsModule,
    SurfacePanelComponent,
    HmsCrudEmptyStateComponent,
    HmsTableLoadingBodyComponent,
    HmsFilterChipsComponent,
    DrawerModule,
    TableModule,
    TagModule,
    MessageModule,
    ButtonModule,
    DialogModule,
    InputTextModule,
    TextareaModule,
    SelectModule,
    DatePickerModule,
    PatientLabHistoryDialogComponent,
  ],
  templateUrl: './patients.page.html',
  styleUrl: './patients.page.scss',
})
export class PatientsPage implements OnInit {
  private readonly api = inject(PatientsApiService);
  private readonly bloodTypesApi = inject(BloodTypesApiService);
  private readonly session = inject(AuthSessionService);
  private readonly confirm = inject(ConfirmationService);
  private readonly messages = inject(MessageService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly moduleAccess = inject(ModuleAccessService);
  readonly menuPerms = inject(MenuPermissionService);
  readonly labHistoryDialog = viewChild(PatientLabHistoryDialogComponent);
  private readonly patientImportInput = viewChild<ElementRef<HTMLInputElement>>('patientImport');
  readonly showLabHistory = this.moduleAccess.hasLaboratory;

  rows: Patient[] = [];
  totalCount = 0;
  loading = false;
  errorMessage: string | null = null;
  readonly pageSize = 20;
  tablePageSize = this.pageSize;

  get showPaginator(): boolean {
    return showCrudPaginator(this.totalCount, this.tablePageSize);
  }

  get canCreatePatient(): boolean {
    return this.menuPerms.can('clinical.patients', 'create');
  }

  exportingExcel = false;
  importingExcel = false;

  /** Toolbar: server-side search + status chips. */
  search = '';
  statusFilter: PatientStatusFilter = 'all';
  statusCounts: Record<PatientStatusFilter, number | null> = { all: null, Active: null, Inactive: null };
  tableFirst = 0;
  private readonly search$ = new Subject<string>();
  private readonly destroyRef = inject(DestroyRef);
  private readonly visitsApi = inject(PatientVisitsApiService);
  private readonly router = inject(Router);

  /** L3 patient details drawer. */
  drawerOpen = false;
  drawerPatient: Patient | null = null;
  drawerTab: 'overview' | 'visits' = 'overview';
  drawerVisits: PatientVisitRegisterLogItemResponse[] = [];
  drawerVisitsTotal: number | null = null;
  drawerVisitsLoading = false;
  private drawerVisitsSub: Subscription | null = null;

  get statusChips(): HmsFilterChip<PatientStatusFilter>[] {
    return [
      { label: 'All', value: 'all', count: this.formatCount(this.statusCounts.all) },
      { label: 'Active', value: 'Active', count: this.formatCount(this.statusCounts.Active) },
      { label: 'Inactive', value: 'Inactive', count: this.formatCount(this.statusCounts.Inactive) },
    ];
  }

  get subtitle(): string {
    const total = this.statusCounts.all;
    return total == null
      ? 'Register and manage patient records'
      : `Register and manage patient records · ${total.toLocaleString()} total`;
  }

  get hasActiveFilter(): boolean {
    return this.statusFilter !== 'all' || this.search.trim().length > 0;
  }

  get countText(): string {
    if (this.loading && !this.rows.length) return 'Loading…';
    const total = this.statusCounts.all;
    if (this.hasActiveFilter) {
      return total != null
        ? `${this.totalCount.toLocaleString()} of ${total.toLocaleString()} match`
        : `${this.totalCount.toLocaleString()} match`;
    }
    if (!this.totalCount) return '0 patients';
    const from = this.tableFirst + 1;
    const to = this.tableFirst + this.rows.length;
    return `Showing ${from}–${to} of ${this.totalCount.toLocaleString()}`;
  }

  private formatCount(n: number | null): string | null {
    return n == null ? null : n.toLocaleString();
  }

  onSearchInput(value: string): void {
    this.search$.next(value);
  }

  setStatusFilter(value: PatientStatusFilter): void {
    if (this.statusFilter === value) return;
    this.statusFilter = value;
    this.reloadTable();
  }

  clearFilters(): void {
    this.search = '';
    this.statusFilter = 'all';
    this.reloadTable();
  }

  private get listQuery(): { status?: string; search?: string } {
    const search = this.search.trim();
    return {
      ...(this.statusFilter !== 'all' ? { status: this.statusFilter } : {}),
      ...(search ? { search } : {}),
    };
  }

  private loadStatusCounts(): void {
    forkJoin({
      all: this.api.getPaged({ page: 1, pageSize: 1 }),
      active: this.api.getPaged({ status: 'Active', page: 1, pageSize: 1 }),
      inactive: this.api.getPaged({ status: 'Inactive', page: 1, pageSize: 1 }),
    }).subscribe({
      next: ({ all, active, inactive }) => {
        this.statusCounts = { all: all.totalCount, Active: active.totalCount, Inactive: inactive.totalCount };
        this.cdr.markForCheck();
      },
      error: () => {
        this.statusCounts = { all: null, Active: null, Inactive: null };
        this.cdr.markForCheck();
      },
    });
  }

  // ── L3 details drawer ────────────────────────────────────────────────

  patientInitials(p: Patient): string {
    return `${p.firstName?.[0] ?? ''}${p.lastName?.[0] ?? ''}`.toUpperCase() || '?';
  }

  patientAge(p: Patient): number | null {
    if (!p.dateOfBirth) return null;
    const age = completedAgeFromIsoDateOfBirth(p.dateOfBirth);
    return Number.isFinite(age) ? age : null;
  }

  patientAddress(p: Patient): string | null {
    const parts = [p.address, p.city, p.state, p.zipCode].map((v) => (v ?? '').trim()).filter(Boolean);
    return parts.length ? parts.join(', ') : null;
  }

  openDetails(row: Patient): void {
    this.drawerPatient = row;
    this.drawerTab = 'overview';
    this.drawerOpen = true;
    this.loadDrawerVisits(row);
  }

  closeDetails(): void {
    this.drawerOpen = false;
    this.drawerPatient = null;
    this.drawerVisitsSub?.unsubscribe();
    this.drawerVisitsSub = null;
  }

  editFromDrawer(): void {
    const p = this.drawerPatient;
    if (!p) return;
    this.drawerOpen = false;
    this.openEdit(p);
  }

  labHistoryFromDrawer(): void {
    const p = this.drawerPatient;
    if (p) this.openLabHistory(p);
  }

  newVisitFromDrawer(): void {
    this.drawerOpen = false;
    void this.router.navigate(['/app/clinical/patient-registration']);
  }

  private loadDrawerVisits(p: Patient): void {
    this.drawerVisitsSub?.unsubscribe();
    this.drawerVisits = [];
    this.drawerVisitsTotal = null;
    this.drawerVisitsLoading = true;
    // Visits cannot predate the patient record; the register log needs an explicit range.
    const created = new Date(p.createdAt);
    const from = Number.isNaN(created.getTime()) ? new Date(2000, 0, 1) : created;
    from.setDate(from.getDate() - 1);
    const today = new Date();
    this.drawerVisitsSub = this.visitsApi
      .getRegisterLog({
        patientId: p.id,
        fromDate: formatLocalDateIso(from),
        toDate: formatLocalDateIso(today),
        page: 1,
        pageSize: 5,
      })
      .pipe(finalize(() => (this.drawerVisitsLoading = false)))
      .subscribe({
        next: (res) => {
          this.drawerVisits = [...(res.items ?? [])].sort((a, b) => b.visitDate.localeCompare(a.visitDate));
          this.drawerVisitsTotal = res.totalCount ?? this.drawerVisits.length;
          this.cdr.markForCheck();
        },
        error: () => {
          this.drawerVisits = [];
          this.drawerVisitsTotal = null;
          this.cdr.markForCheck();
        },
      });
  }

  dialogOpen = false;
  saving = false;
  editingId: number | null = null;

  formPatientNumber = '';
  formFirstName = '';
  formLastName = '';
  /** Calendar date of birth; synced with age years / months / days. */
  formDob: Date | null = null;
  formAgeYmdText = '';
  private syncingDobAge = false;
  readonly maxDobDate = new Date();
  formGender = 'Male';
  formBloodTypeId: number | null = null;
  bloodTypeOptions: BloodTypeOption[] = [];
  formPhone = '';
  formEmail = '';
  formAddress = '';
  formCity = '';
  formState = '';
  formZip = '';
  formEmerName = '';
  formEmerPhone = '';
  formEmerRel = '';
  formInsProvider = '';
  formInsPolicy = '';
  formPatientPictureBase64: string | null = null;
  formStatus = 'Active';

  readonly genderOptions = [
    { label: 'Male', value: 'Male' },
    { label: 'Female', value: 'Female' },
    { label: 'Other', value: 'Other' },
  ];
  readonly statusOptions = [
    { label: 'Active', value: 'Active' },
    { label: 'Inactive', value: 'Inactive' },
  ];

  onFormDobChange(): void {
    if (this.syncingDobAge) return;
    if (!this.formDob) {
      this.formAgeYmdText = '';
      return;
    }
    if (this.formDob.getTime() >= Date.now()) {
      this.messages.add({
        severity: 'warn',
        summary: 'Validation',
        detail: 'Date of birth must be before today.',
      });
      this.formDob = null;
      this.formAgeYmdText = '';
      return;
    }
    this.syncingDobAge = true;
    const a = completedAgeYmdFromDate(this.formDob);
    this.formAgeYmdText = formatAgeYmdForInput(a);
    this.syncingDobAge = false;
  }

  onFormAgeYmdInput(ev: Event): void {
    if (this.syncingDobAge) return;
    const el = ev.target as HTMLInputElement;
    const caret = el.selectionStart ?? el.value.length;
    const digitIdx = digitIndexBeforeCaret(el.value, caret);
    const formatted = formatAgeYmdAutoFromDigits(digitsOnlyAgeYmd(el.value));
    this.formAgeYmdText = formatted;
    const pos = caretAfterDigitIndex(formatted, digitIdx);
    queueMicrotask(() => {
      try {
        el.setSelectionRange(pos, pos);
      } catch {
        /* ignore */
      }
    });
    this.syncFormAgeFromField();
  }

  private syncFormAgeFromField(): void {
    if (this.syncingDobAge) return;
    const t = this.formAgeYmdText.trim();
    if (!t) {
      this.syncingDobAge = true;
      this.formDob = null;
      this.syncingDobAge = false;
      this.cdr.markForCheck();
      return;
    }
    const parsed = parseAgeYmdFromUserInput(this.formAgeYmdText);
    if (!parsed) {
      this.cdr.markForCheck();
      return;
    }
    if (parsed.years + parsed.months + parsed.days === 0) {
      this.syncingDobAge = true;
      this.formDob = null;
      this.syncingDobAge = false;
      this.cdr.markForCheck();
      return;
    }
    this.syncingDobAge = true;
    this.formDob = dateOfBirthFromAgeYmdDate(parsed.years, parsed.months, parsed.days);
    this.syncingDobAge = false;
    this.cdr.markForCheck();
  }

  onFormAgeYmdBlur(): void {
    if (this.syncingDobAge) return;
    const t = this.formAgeYmdText.trim();
    if (!t) return;
    const parsed = parseAgeYmdFromUserInput(this.formAgeYmdText);
    if (parsed && parsed.years + parsed.months + parsed.days > 0) {
      this.syncingDobAge = true;
      this.formAgeYmdText = formatAgeYmdForInput(parsed);
      this.syncingDobAge = false;
      this.cdr.markForCheck();
      return;
    }
    this.messages.add({
      severity: 'warn',
      summary: 'Age',
      detail: 'Use years, months, and days like 45-6-12 or 45 (years only).',
    });
    this.syncingDobAge = true;
    this.formAgeYmdText = this.formDob ? formatAgeYmdForInput(completedAgeYmdFromDate(this.formDob)) : '';
    this.syncingDobAge = false;
    this.cdr.markForCheck();
  }

  ngOnInit(): void {
    this.moduleAccess.load();
    this.loadStatusCounts();
    this.search$
      .pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.reloadTable(false));
    this.bloodTypesApi.getAll().subscribe({
      next: (list) => {
        this.bloodTypeOptions = list;
        this.cdr.markForCheck();
      },
      error: () => {
        this.bloodTypeOptions = [];
        this.messages.add({
          severity: 'error',
          summary: 'Blood types',
          detail: 'Unable to load blood type options.',
        });
        this.cdr.markForCheck();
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
    this.api
      .getPaged({ ...this.listQuery, page, pageSize: rows })
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (res) => {
          this.rows = res.items;
          this.totalCount = res.totalCount;
          this.cdr.markForCheck();
        },
        error: () => {
          this.errorMessage = 'Unable to load patients.';
          this.cdr.markForCheck();
        },
      });
  }

  reloadTable(refreshCounts = true): void {
    this.tableFirst = 0;
    if (refreshCounts) {
      this.loadStatusCounts();
    }
    this.loading = true;
    this.errorMessage = null;
    this.api
      .getPaged({ ...this.listQuery, page: 1, pageSize: this.tablePageSize })
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (res) => {
          this.rows = res.items;
          this.totalCount = res.totalCount;
          this.cdr.markForCheck();
        },
        error: () => {
          this.errorMessage = 'Unable to load patients.';
          this.cdr.markForCheck();
        },
      });
  }

  exportExcel(): void {
    this.exportingExcel = true;
    this.api
      .exportExcel()
      .pipe(finalize(() => (this.exportingExcel = false)))
      .subscribe({
        next: (blob) => {
          const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `patients-${stamp}.xlsx`;
          a.click();
          URL.revokeObjectURL(url);
          this.messages.add({ severity: 'success', summary: 'Export', detail: 'Excel file downloaded.' });
          this.cdr.markForCheck();
        },
        error: () => {
          this.messages.add({ severity: 'error', summary: 'Export failed', detail: 'Could not download Excel.' });
          this.cdr.markForCheck();
        },
      });
  }

  openImportPicker(): void {
    this.patientImportInput()?.nativeElement.click();
  }

  onImportFileSelected(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    const u = this.session.user();
    if (u?.hospitalId == null || u.hospitalId <= 0) {
      this.messages.add({
        severity: 'warn',
        summary: 'Hospital required',
        detail: 'Sign in with a hospital user to import patients.',
      });
      return;
    }

    this.importingExcel = true;
    this.api
      .importExcel(file)
      .pipe(finalize(() => (this.importingExcel = false)))
      .subscribe({
        next: (res: PatientImportResult) => {
          const detail = `Created ${res.created}, updated ${res.updated}, failed ${res.failed}.`;
          this.messages.add({
            severity: res.failed > 0 ? 'warn' : 'success',
            summary: 'Import finished',
            detail,
          });
          this.reloadTable();
          this.cdr.markForCheck();
        },
        error: (err: { error?: { message?: string } }) => {
          this.messages.add({
            severity: 'error',
            summary: 'Import failed',
            detail: err?.error?.message ?? 'Upload or parse failed.',
          });
          this.cdr.markForCheck();
        },
      });
  }

  openCreate(): void {
    this.editingId = null;
    this.formPatientNumber = '';
    this.formFirstName = '';
    this.formLastName = '';
    this.formDob = null;
    this.formAgeYmdText = '';
    this.formGender = 'Male';
    this.formBloodTypeId = null;
    this.formPhone = '';
    this.formEmail = '';
    this.formAddress = '';
    this.formCity = '';
    this.formState = '';
    this.formZip = '';
    this.formEmerName = '';
    this.formEmerPhone = '';
    this.formEmerRel = '';
    this.formInsProvider = '';
    this.formInsPolicy = '';
    this.formPatientPictureBase64 = null;
    this.formStatus = 'Active';
    this.dialogOpen = true;
  }

  openEdit(row: Patient): void {
    this.editingId = row.id;
    this.formPatientNumber = row.patientNumber;
    this.formFirstName = row.firstName;
    this.formLastName = row.lastName;
    if (row.dateOfBirth) {
      this.syncingDobAge = true;
      this.formDob = parseIsoToLocalDate(row.dateOfBirth);
      if (this.formDob) {
        const a = completedAgeYmdFromDate(this.formDob);
        this.formAgeYmdText = formatAgeYmdForInput(a);
      } else {
        this.formAgeYmdText = '';
      }
      this.syncingDobAge = false;
    } else {
      this.formDob = null;
      this.formAgeYmdText = '';
    }
    this.formGender = row.gender;
    this.formBloodTypeId = row.bloodTypeId ?? null;
    this.formPhone = row.phone ?? '';
    this.formEmail = row.email ?? '';
    this.formAddress = row.address ?? '';
    this.formCity = row.city ?? '';
    this.formState = row.state ?? '';
    this.formZip = row.zipCode ?? '';
    this.formEmerName = row.emergencyContactName ?? '';
    this.formEmerPhone = row.emergencyContactPhone ?? '';
    this.formEmerRel = row.emergencyContactRelation ?? '';
    this.formInsProvider = row.insuranceProvider ?? '';
    this.formInsPolicy = row.insurancePolicyNumber ?? '';
    this.formPatientPictureBase64 = row.patientPictureBase64 ?? null;
    this.formStatus = row.status;
    this.dialogOpen = true;
  }

  onPatientPictureSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      this.formPatientPictureBase64 = typeof reader.result === 'string' ? reader.result : null;
      this.cdr.markForCheck();
    };
    reader.onerror = () => {
      this.messages.add({
        severity: 'error',
        summary: 'Picture',
        detail: 'Could not read selected image.',
      });
    };
    reader.readAsDataURL(file);
    input.value = '';
  }

  clearPatientPicture(): void {
    this.formPatientPictureBase64 = null;
    this.cdr.markForCheck();
  }

  closeDialog(): void {
    this.dialogOpen = false;
  }

  save(): void {
    if (!this.formDob) {
      this.messages.add({
        severity: 'warn',
        summary: 'Validation',
        detail: 'Select date of birth (or enter age).',
      });
      return;
    }
    if (this.formDob.getTime() >= Date.now()) {
      this.messages.add({
        severity: 'warn',
        summary: 'Validation',
        detail: 'Date of birth must be before today.',
      });
      return;
    }
    if (
      !this.formFirstName.trim() ||
      !this.formLastName.trim() ||
      !this.formGender ||
      !this.formPhone.trim()
    ) {
      this.messages.add({ severity: 'warn', summary: 'Validation', detail: 'Fill required fields including phone.' });
      return;
    }
    const dob = formatLocalDateIso(this.formDob);
    this.saving = true;
    if (this.editingId == null) {
      this.api
        .create({
          firstName: this.formFirstName.trim(),
          lastName: this.formLastName.trim(),
          dateOfBirth: dob,
          gender: this.formGender,
          ...(this.formBloodTypeId != null ? { bloodTypeId: this.formBloodTypeId } : {}),
          phone: this.formPhone.trim(),
          email: this.formEmail.trim() || null,
          address: this.formAddress.trim() || null,
          city: this.formCity.trim() || null,
          state: this.formState.trim() || null,
          zipCode: this.formZip.trim() || null,
          emergencyContactName: this.formEmerName.trim() || null,
          emergencyContactPhone: this.formEmerPhone.trim() || null,
          emergencyContactRelation: this.formEmerRel.trim() || null,
          insuranceProvider: this.formInsProvider.trim() || null,
          insurancePolicyNumber: this.formInsPolicy.trim() || null,
          patientPictureBase64: this.formPatientPictureBase64,
          status: this.formStatus,
        })
        .pipe(finalize(() => (this.saving = false)))
        .subscribe({
          next: () => {
            this.messages.add({ severity: 'success', summary: 'Created', detail: 'Patient saved.' });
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
        .update(this.editingId, {
          patientNumber: this.formPatientNumber.trim(),
          firstName: this.formFirstName.trim(),
          lastName: this.formLastName.trim(),
          dateOfBirth: dob,
          gender: this.formGender,
          clearBloodType: this.formBloodTypeId == null,
          ...(this.formBloodTypeId != null ? { bloodTypeId: this.formBloodTypeId } : {}),
          phone: this.formPhone.trim(),
          email: this.formEmail.trim() || null,
          address: this.formAddress.trim() || null,
          city: this.formCity.trim() || null,
          state: this.formState.trim() || null,
          zipCode: this.formZip.trim() || null,
          emergencyContactName: this.formEmerName.trim() || null,
          emergencyContactPhone: this.formEmerPhone.trim() || null,
          emergencyContactRelation: this.formEmerRel.trim() || null,
          insuranceProvider: this.formInsProvider.trim() || null,
          insurancePolicyNumber: this.formInsPolicy.trim() || null,
          patientPictureBase64: this.formPatientPictureBase64,
          status: this.formStatus,
        })
        .pipe(finalize(() => (this.saving = false)))
        .subscribe({
          next: () => {
            this.messages.add({ severity: 'success', summary: 'Updated', detail: 'Patient saved.' });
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

  confirmDelete(row: Patient): void {
    this.confirm.confirm({
      message: `<b>${escapeHtml(`${row.firstName} ${row.lastName}`.trim())}</b> (${escapeHtml(row.patientNumber)}) will be removed. This can't be undone.`,
      header: 'Delete patient?',
      icon: 'pi pi-trash',
      acceptLabel: 'Delete patient',
      rejectLabel: 'Cancel',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => {
        this.api.delete(row.id).subscribe({
          next: () => {
            this.messages.add({ severity: 'success', summary: 'Deleted', detail: 'Patient removed.' });
            if (this.drawerPatient?.id === row.id) {
              this.closeDetails();
            }
            this.reloadTable();
          },
          error: () => {
            this.messages.add({ severity: 'error', summary: 'Error', detail: 'Delete failed.' });
          },
        });
      },
    });
  }

  openLabHistory(row: Patient): void {
    this.labHistoryDialog()?.open(row);
  }
}
