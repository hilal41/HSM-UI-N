import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { TagModule } from 'primeng/tag';
import { TableModule } from 'primeng/table';
import { TextareaModule } from 'primeng/textarea';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { finalize } from 'rxjs';
import { MedicineUsagesApiService } from '../../../core/api/medicine-usages-api.service';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import type { CreateMedicineUsageRequest, MedicineUsage, UpdateMedicineUsageRequest } from '../../../core/models/api-contracts';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import {
  HmsFilterChipsComponent,
  type HmsFilterChip,
} from '../../../shared/components/hms-filter-chips/hms-filter-chips.component';
import { HmsTableLoadingBodyComponent } from '../../../shared/components/hms-table-loading-body/hms-table-loading-body.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';
import {
  MEDICINE_USAGE_PRESETS,
  findMatchingMedicineUsagePresetId,
  medicineUsagePresetById,
} from './medicine-usage-presets';
import { HmsDatePipe } from '../../../shared/pipes/hms-date.pipe';

@Component({
  selector: 'app-medicine-usages-page',
  imports: [
    HmsDatePipe,
    FormsModule,
    SurfacePanelComponent,
    HmsTableLoadingBodyComponent,
    HmsCrudEmptyStateComponent,
    HmsFilterChipsComponent,
    DialogModule,
    MessageModule,
    ButtonModule,
    TableModule,
    InputTextModule,
    TextareaModule,
    ToggleSwitchModule,
    TagModule,
  ],
  templateUrl: './medicine-usages.page.html',
  styleUrl: './medicine-usages.page.scss',
})
export class MedicineUsagesPage implements OnInit {
  private readonly api = inject(MedicineUsagesApiService);
  private readonly session = inject(AuthSessionService);
  private readonly confirm = inject(ConfirmationService);
  private readonly messages = inject(MessageService);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly presets = MEDICINE_USAGE_PRESETS;
  private readonly savedPageSize = 100;
  readonly savedTablePageSize = 10;

  saving = false;
  /** Save error shown inside the dialog. */
  errorMessage: string | null = null;
  /** List load error shown above the table. */
  listError: string | null = null;
  dialogOpen = false;

  search = '';
  statusFilter: 'all' | 'active' | 'inactive' = 'all';

  savedRows: MedicineUsage[] = [];
  savedLoading = false;

  editingId: number | null = null;
  selectedPresetId: number | null = 1;
  draftShortCode = '';
  draftDescription = '';
  draftIsActive = true;

  ngOnInit(): void {
    this.startNew();
    this.loadSavedList();
  }

  get filteredRows(): MedicineUsage[] {
    const q = this.search.trim().toLowerCase();
    return this.savedRows.filter((r) => {
      if (this.statusFilter === 'active' && !r.isActive) return false;
      if (this.statusFilter === 'inactive' && r.isActive) return false;
      if (!q) return true;
      return (
        r.shortCode.toLowerCase().includes(q) ||
        (r.description ?? '').toLowerCase().includes(q) ||
        (this.presetName(r) ?? '').toLowerCase().includes(q)
      );
    });
  }

  get statusChips(): HmsFilterChip<'all' | 'active' | 'inactive'>[] {
    const active = this.savedRows.filter((r) => r.isActive).length;
    return [
      { label: 'All', value: 'all', count: this.savedRows.length },
      { label: 'Active', value: 'active', count: active },
      { label: 'Inactive', value: 'inactive', count: this.savedRows.length - active },
    ];
  }

  get countText(): string {
    if (this.savedLoading && !this.savedRows.length) return '';
    const n = this.filteredRows.length;
    if (this.search.trim() || this.statusFilter !== 'all') {
      return `${n} of ${this.savedRows.length} match`;
    }
    return `${n} ${n === 1 ? 'pattern' : 'patterns'}`;
  }

  get noMatchTitle(): string {
    const q = this.search.trim();
    return q ? `No usages match “${q}”` : 'No usages match this filter';
  }

  /** Friendly name for standard codes (OD, BID…) from the template list. */
  presetName(row: MedicineUsage): string | null {
    const code = row.shortCode.trim().toLowerCase();
    return this.presets.find((p) => p.shortCode.toLowerCase() === code)?.name ?? null;
  }

  clearFilters(): void {
    this.search = '';
    this.statusFilter = 'all';
  }

  openCreate(): void {
    this.startNew();
    this.errorMessage = null;
    this.dialogOpen = true;
  }

  onDialogHide(): void {
    this.dialogOpen = false;
    this.errorMessage = null;
  }

  loadSavedList(): void {
    this.savedLoading = true;
    this.api
      .getPaged({ page: 1, pageSize: this.savedPageSize })
      .pipe(finalize(() => (this.savedLoading = false)))
      .subscribe({
        next: (res) => {
          this.savedRows = res.items;
          this.listError = null;
          this.cdr.markForCheck();
        },
        error: () => {
          this.savedRows = [];
          this.listError = 'Unable to load medicine usages.';
          this.cdr.markForCheck();
        },
      });
  }

  isPresetActive(id: number): boolean {
    return this.selectedPresetId === id;
  }

  applyPreset(id: number): void {
    const p = medicineUsagePresetById(id);
    if (!p) return;
    this.editingId = null;
    this.selectedPresetId = p.id;
    this.draftShortCode = p.shortCode;
    this.draftDescription = p.description;
    this.errorMessage = null;
    this.cdr.markForCheck();
  }

  syncPresetHighlight(): void {
    this.selectedPresetId = findMatchingMedicineUsagePresetId(this.draftShortCode, this.draftDescription);
    this.cdr.markForCheck();
  }

  startNew(): void {
    this.editingId = null;
    this.applyPreset(1);
    this.draftIsActive = true;
    this.cdr.markForCheck();
  }

  openSaved(row: MedicineUsage): void {
    this.editingId = row.id;
    this.draftShortCode = row.shortCode;
    this.draftDescription = row.description ?? '';
    this.draftIsActive = row.isActive;
    this.selectedPresetId = findMatchingMedicineUsagePresetId(row.shortCode, row.description);
    this.errorMessage = null;
    this.dialogOpen = true;
    this.cdr.markForCheck();
  }

  save(): void {
    const code = this.draftShortCode.trim();
    if (!code) {
      this.messages.add({ severity: 'warn', summary: 'Validation', detail: 'Short code is required.' });
      return;
    }

    const u = this.session.user();
    if (this.editingId == null) {
      const body: CreateMedicineUsageRequest = {
        shortCode: code,
        description: this.draftDescription.trim() || null,
        isActive: this.draftIsActive,
      };
      if (u?.hospitalId == null && (body.hospitalId == null || body.hospitalId <= 0)) {
        this.messages.add({
          severity: 'warn',
          summary: 'Hospital required',
          detail: 'Sign in with a hospital user, or extend the form with hospital selection for platform users.',
        });
        return;
      }

      this.errorMessage = null;
      this.saving = true;
      this.api
        .create(body)
        .pipe(finalize(() => (this.saving = false)))
        .subscribe({
          next: () => {
            this.messages.add({ severity: 'success', summary: 'Saved', detail: 'Usage added for your hospital.' });
            this.dialogOpen = false;
            this.startNew();
            this.loadSavedList();
            this.cdr.markForCheck();
          },
          error: (err: { error?: { message?: string } }) => {
            const msg = err?.error?.message ?? 'Save failed.';
            this.errorMessage = msg;
            this.messages.add({ severity: 'error', summary: 'Error', detail: msg });
            this.cdr.markForCheck();
          },
        });
    } else {
      const body: UpdateMedicineUsageRequest = {
        shortCode: code,
        description: this.draftDescription.trim() || null,
        isActive: this.draftIsActive,
      };
      this.errorMessage = null;
      this.saving = true;
      this.api
        .update(this.editingId, body)
        .pipe(finalize(() => (this.saving = false)))
        .subscribe({
          next: () => {
            this.messages.add({ severity: 'success', summary: 'Updated', detail: 'Usage saved.' });
            this.dialogOpen = false;
            this.startNew();
            this.loadSavedList();
            this.cdr.markForCheck();
          },
          error: (err: { error?: { message?: string } }) => {
            const msg = err?.error?.message ?? 'Update failed.';
            this.errorMessage = msg;
            this.messages.add({ severity: 'error', summary: 'Error', detail: msg });
            this.cdr.markForCheck();
          },
        });
    }
  }

  confirmDelete(row: MedicineUsage): void {
    this.confirm.confirm({
      message: `<b>${escapeHtml(row.shortCode)}</b> will be removed from your dose patterns. This can't be undone.`,
      header: 'Delete usage?',
      icon: 'pi pi-trash',
      acceptLabel: 'Delete usage',
      rejectLabel: 'Cancel',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => {
        this.api.delete(row.id).subscribe({
          next: () => {
            this.savedRows = this.savedRows.filter((r) => r.id !== row.id);
            if (this.editingId === row.id) {
              this.startNew();
            }
            this.messages.add({ severity: 'success', summary: 'Deleted', detail: 'Usage removed.' });
            this.loadSavedList();
            this.cdr.markForCheck();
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
