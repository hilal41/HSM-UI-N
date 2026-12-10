import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { TooltipModule } from 'primeng/tooltip';
import { finalize } from 'rxjs';
import { RolesApiService } from '../../../core/api/roles-api.service';
import type { Role } from '../../../core/models/api-contracts';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import { HmsTableLoadingBodyComponent } from '../../../shared/components/hms-table-loading-body/hms-table-loading-body.component';
import {
  HmsFilterChip,
  HmsFilterChipsComponent,
} from '../../../shared/components/hms-filter-chips/hms-filter-chips.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';
import { showCrudPaginator } from '../../../shared/utils/crud-page.state';

@Component({
  selector: 'app-roles-page',
  imports: [
    FormsModule,
    SurfacePanelComponent,
    HmsCrudEmptyStateComponent,
    HmsFilterChipsComponent,
    HmsTableLoadingBodyComponent,
    TableModule,
    TooltipModule,
    InputTextModule,
    MessageModule,
    ButtonModule,
  ],
  templateUrl: './roles.page.html',
  styleUrl: './roles.page.scss',
})
export class RolesPage implements OnInit {
  private readonly api = inject(RolesApiService);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmationService);
  private readonly messages = inject(MessageService);

  rows: Role[] = [];
  filteredRows: Role[] = [];
  loading = false;
  errorMessage: string | null = null;
  search = '';
  typeFilter: 'all' | 'system' | 'custom' = 'all';

  get showPaginator(): boolean {
    return showCrudPaginator(this.filteredRows.length, 15);
  }

  get typeChips(): HmsFilterChip<'all' | 'system' | 'custom'>[] {
    const system = this.rows.filter((r) => r.isSystemRole).length;
    return [
      { label: 'All', value: 'all', count: this.rows.length },
      { label: 'System', value: 'system', count: system },
      { label: 'Custom', value: 'custom', count: this.rows.length - system },
    ];
  }

  get hasActiveFilter(): boolean {
    return this.search.trim().length > 0 || this.typeFilter !== 'all';
  }

  onTypeFilter(value: 'all' | 'system' | 'custom' | null | undefined): void {
    this.typeFilter = value ?? 'all';
    this.applyFilters();
  }

  clearFilters(): void {
    this.search = '';
    this.typeFilter = 'all';
    this.applyFilters();
  }

  applyFilters(): void {
    const q = this.search.trim().toLowerCase();
    this.filteredRows = this.rows.filter((r) => {
      if (this.typeFilter === 'system' && !r.isSystemRole) return false;
      if (this.typeFilter === 'custom' && r.isSystemRole) return false;
      if (!q) return true;
      return r.name.toLowerCase().includes(q) || (r.description ?? '').toLowerCase().includes(q);
    });
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.errorMessage = null;
    this.api
      .getAll()
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (data) => {
          this.rows = data;
          this.applyFilters();
        },
        error: () => (this.errorMessage = 'Unable to load roles.'),
      });
  }

  openCreate(): void {
    void this.router.navigate(['/app/admin/roles/new']);
  }

  openEdit(row: Role): void {
    void this.router.navigate(['/app/admin/roles/edit', row.id]);
  }

  confirmDelete(row: Role): void {
    this.confirm.confirm({
      header: 'Delete role?',
      message: `Delete role <b>${row.name.replace(/</g, '&lt;')}</b>? Users with this role will lose its permissions. This cannot be undone.`,
      icon: 'pi pi-trash',
      acceptButtonStyleClass: 'p-button-danger',
      acceptLabel: 'Delete role',
      rejectLabel: 'Cancel',
      accept: () => this.delete(row),
    });
  }

  private delete(row: Role): void {
    this.api.delete(row.id).subscribe({
      next: () => {
        this.messages.add({ severity: 'success', summary: 'Deleted', detail: 'Role deleted.' });
        this.load();
      },
      error: (err: { error?: { message?: string } }) => {
        this.messages.add({
          severity: 'error',
          summary: 'Delete failed',
          detail: err?.error?.message ?? 'Could not delete role.',
        });
      },
    });
  }
}
