import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import { finalize } from 'rxjs';
import { BranchesApiService } from '../../../core/api/branches-api.service';
import { HospitalConfigurationApiService } from '../../../core/api/hospital-configuration-api.service';
import { MeApiService } from '../../../core/api/me-api.service';
import type { Hospital, HospitalConfigurationOption } from '../../../core/models/api-contracts';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { MenuAccessService } from '../../../core/services/menu-access.service';
import { MenuPermissionService } from '../../../core/services/menu-permission.service';
import { HmsBlockSkeletonComponent } from '../../../shared/components/hms-block-skeleton/hms-block-skeleton.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';

/**
 * Business profile page of the Settings console. The wording stays neutral because the same
 * page serves a hospital, a clinic and a standalone medical store.
 * Type/size choices come from the database-backed configuration schema;
 * localization, MRN, and slip layouts live on their own child pages.
 * Status and branch-management allowance are Developer-controlled (read-only here).
 */
@Component({
  selector: 'app-my-hospital-page',
  imports: [
    FormsModule,
    SurfacePanelComponent,
    HmsBlockSkeletonComponent,
    InputTextModule,
    SelectModule,
    ButtonModule,
    MessageModule,
    TagModule,
  ],
  templateUrl: './my-hospital.page.html',
  styleUrl: './my-hospital.page.scss',
})
export class MyHospitalPage implements OnInit {
  private readonly meApi = inject(MeApiService);
  private readonly configApi = inject(HospitalConfigurationApiService);
  private readonly messages = inject(MessageService);
  private readonly menuPerms = inject(MenuPermissionService);
  private readonly menuAccess = inject(MenuAccessService);
  private readonly branchesApi = inject(BranchesApiService);
  private readonly session = inject(AuthSessionService);
  private readonly router = inject(Router);

  /** Branches shown in the aside (full list when permitted, else the user's own branches). */
  branches: { id: number; name: string; code: string; status: string | null; isMain: boolean }[] = [];
  branchesLoading = false;

  loading = false;
  saving = false;
  errorMessage: string | null = null;
  hospital: Hospital | null = null;

  name = '';
  address = '';
  phone = '';
  email = '';
  website = '';
  businessRegistrationNumber = '';
  tagline = '';
  licenseNumber = '';
  taxNumber = '';
  hospitalType: string | null = null;
  hospitalSize: string | null = null;
  /** Base64 data URL or raw base64; sent on save. */
  logoBase64 = '';
  status: string | null = null;

  /** Choices come from the database-backed configuration schema. */
  hospitalTypeOptions: HospitalConfigurationOption[] = [];
  hospitalSizeOptions: HospitalConfigurationOption[] = [];

  private readonly maxLogoBytes = 2 * 1024 * 1024;

  get canEdit(): boolean {
    return this.menuPerms.can('hospital.configuration.profile', 'edit');
  }

  get canManageBranches(): boolean {
    return this.menuAccess.canAccessUrl('/app/admin/hospitals');
  }

  get pageTitle(): string {
    return this.canEdit ? 'Business profile' : 'My business';
  }

  get pageSubtitle(): string {
    if (this.canEdit) return 'Identity, contact details, compliance, and branding';
    const name = this.hospital?.name;
    return name ? `${name} · what your account can see and do` : 'What your account can see and do';
  }

  get activeBranchName(): string | null {
    return this.session.activeBranch()?.name ?? null;
  }

  get roleName(): string | null {
    return this.session.user()?.roleName ?? null;
  }

  branchSeverity(status: string | null): 'success' | 'warn' | 'danger' | 'secondary' {
    switch ((status ?? '').toLowerCase()) {
      case 'active':
        return 'success';
      case 'closed':
      case 'inactive':
        return 'danger';
      case '':
        return 'secondary';
      default:
        return 'warn';
    }
  }

  manageBranches(): void {
    void this.router.navigateByUrl('/app/admin/hospitals');
  }

  /** Discards unsaved edits by re-applying the last loaded profile. */
  cancel(): void {
    if (this.hospital) this.applyHospital(this.hospital);
  }

  get displayName(): string {
    return this.name || this.hospital?.name || '—';
  }

  get hospitalTypeLabel(): string | null {
    if (!this.hospitalType) return null;
    return (
      this.hospitalTypeOptions.find((o) => o.value === this.hospitalType)?.label ??
      this.hospitalType
    );
  }

  get hospitalSizeLabel(): string | null {
    if (!this.hospitalSize) return null;
    return (
      this.hospitalSizeOptions.find((o) => o.value === this.hospitalSize)?.label ??
      this.hospitalSize
    );
  }

  get statusSeverity(): 'success' | 'warn' | 'danger' {
    switch ((this.status ?? '').toLowerCase()) {
      case 'active':
        return 'success';
      case 'suspended':
        return 'warn';
      default:
        return 'danger';
    }
  }

  ngOnInit(): void {
    this.loading = true;
    this.meApi
      .getMyHospital()
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (h) => {
          this.applyHospital(h);
          this.loadBranches(h.id);
        },
        error: () => {
          this.errorMessage =
            'No hospital is linked to this account, or the profile could not be loaded (GET /api/v1/Me/hospital).';
        },
      });

    this.configApi.getSettings().subscribe({
      next: (config) => {
        const profile = config.categories.find((c) => c.code.toLowerCase() === 'profile');
        this.hospitalTypeOptions =
          profile?.settings.find((s) => s.key === 'profile.hospitalType')?.options ?? [];
        this.hospitalSizeOptions =
          profile?.settings.find((s) => s.key === 'profile.hospitalSize')?.options ?? [];
      },
      error: () => {
        // Selects stay empty but the rest of the profile remains editable.
      },
    });
  }

  onLogoFileChange(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    if (!file.type.startsWith('image/')) {
      this.messages.add({
        severity: 'warn',
        summary: 'Logo',
        detail: 'Please choose an image file (PNG, JPEG, etc.).',
      });
      return;
    }
    if (file.size > this.maxLogoBytes) {
      this.messages.add({
        severity: 'warn',
        summary: 'Logo',
        detail: 'Image must be about 2 MB or smaller.',
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      this.logoBase64 = typeof reader.result === 'string' ? reader.result : '';
    };
    reader.readAsDataURL(file);
  }

  clearLogo(): void {
    this.logoBase64 = '';
  }

  save(): void {
    if (!this.hospital) return;
    this.saving = true;
    this.meApi
      .updateMyHospital({
        name: this.name || undefined,
        address: this.address || undefined,
        phone: this.phone || undefined,
        email: this.email || undefined,
        website: this.website,
        businessRegistrationNumber: this.businessRegistrationNumber,
        tagline: this.tagline,
        logoBase64: this.logoBase64,
        licenseNumber: this.licenseNumber || null,
        taxNumber: this.taxNumber || null,
        hospitalType: this.hospitalType || null,
        hospitalSize: this.hospitalSize || null,
      })
      .pipe(finalize(() => (this.saving = false)))
      .subscribe({
        next: (h) => {
          this.applyHospital(h);
          this.messages.add({
            severity: 'success',
            summary: 'Saved',
            detail: 'Business profile updated.',
          });
        },
        error: (err: { error?: { message?: string } }) => {
          this.messages.add({
            severity: 'error',
            summary: 'Update failed',
            detail: err?.error?.message ?? 'Could not save changes.',
          });
        },
      });
  }

  private loadBranches(hospitalId: number): void {
    const fallback = () => {
      this.branches = this.session.branches().map((b) => ({
        id: b.id,
        name: b.name,
        code: b.code,
        status: null,
        isMain: b.isMain,
      }));
    };
    if (!this.canManageBranches) {
      fallback();
      return;
    }
    this.branchesLoading = true;
    this.branchesApi
      .getAll(undefined, hospitalId)
      .pipe(finalize(() => (this.branchesLoading = false)))
      .subscribe({
        next: (list) => {
          this.branches = list.map((b) => ({
            id: b.id,
            name: b.name,
            code: b.code,
            status: b.status,
            isMain: b.isMain,
          }));
        },
        error: () => fallback(),
      });
  }

  private applyHospital(h: Hospital): void {
    this.hospital = h;
    this.name = h.name;
    this.address = h.address ?? '';
    this.phone = h.phone ?? '';
    this.email = h.email ?? '';
    this.website = h.website ?? '';
    this.businessRegistrationNumber = h.businessRegistrationNumber ?? '';
    this.tagline = h.tagline ?? '';
    this.logoBase64 = h.logoBase64 ?? '';
    this.status = h.status;
    this.licenseNumber = h.licenseNumber ?? '';
    this.taxNumber = h.taxNumber ?? '';
    this.hospitalType = h.hospitalType ?? null;
    this.hospitalSize = h.hospitalSize ?? null;
  }
}
