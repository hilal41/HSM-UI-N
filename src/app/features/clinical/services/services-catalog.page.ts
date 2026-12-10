import { DecimalPipe } from '@angular/common';
import { ChangeDetectorRef, Component, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { Table, TableLazyLoadEvent, TableModule } from 'primeng/table';
import { finalize } from 'rxjs';
import { ClinicalServicesApiService } from '../../../core/api/clinical-services-api.service';
import { ServiceCategoriesApiService } from '../../../core/api/service-categories-api.service';
import type { ClinicalService, ServiceCategory } from '../../../core/models/api-contracts';
import { MenuPermissionService } from '../../../core/services/menu-permission.service';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import {
  HmsFilterChipsComponent,
  type HmsFilterChip,
} from '../../../shared/components/hms-filter-chips/hms-filter-chips.component';
import { HmsTableLoadingBodyComponent } from '../../../shared/components/hms-table-loading-body/hms-table-loading-body.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';
import { CrudListState } from '../../../shared/utils/crud-page.state';

@Component({
  selector: 'app-services-catalog-page',
  imports: [
    DecimalPipe,
    FormsModule,
    SurfacePanelComponent,
    HmsFilterChipsComponent,
    InputTextModule,
    SelectModule,
    HmsCrudEmptyStateComponent,
    HmsTableLoadingBodyComponent,
    TableModule,
    MessageModule,
    ButtonModule,
  ],
  templateUrl: './services-catalog.page.html',
})
export class ServicesCatalogPage implements OnInit, OnDestroy {
  private readonly api = inject(ClinicalServicesApiService);
  private readonly categoriesApi = inject(ServiceCategoriesApiService);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmationService);
  private readonly messages = inject(MessageService);
  private readonly cdr = inject(ChangeDetectorRef);
  readonly menuPerms = inject(MenuPermissionService);

  readonly list = new CrudListState<ClinicalService>(20);

  @ViewChild('table') private table?: Table;

  /** Up to this many categories render as chips; more fall back to a select. */
  readonly maxCategoryChips = 6;
  search = '';
  categoryFilter: number | null = null;
  categories: ServiceCategory[] = [];
  categoryChips: HmsFilterChip<number | null>[] = [];
  categoryOptions: { label: string; value: number }[] = [];
  private firstRow = 0;
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    this.categoriesApi.getPaged({ page: 1, pageSize: 200 }).subscribe({
      next: (res) => {
        this.categories = res.items;
        this.categoryOptions = res.items.map((c) => ({ label: c.name, value: c.id }));
        this.rebuildChips();
        this.cdr.markForCheck();
      },
      error: () => {
        /* Category filter is optional — list still works without it. */
      },
    });
  }

  ngOnDestroy(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
  }

  get hasActiveFilters(): boolean {
    return !!this.search.trim() || this.categoryFilter != null;
  }

  get noMatchTitle(): string {
    const q = this.search.trim();
    return q ? `No services match “${q}”` : 'No services in this category';
  }

  get countText(): string {
    const total = this.totalCount;
    if (this.loading && !this.rows.length) return '';
    if (!total) return this.hasActiveFilters ? '0 match' : '0 services';
    const from = this.firstRow + 1;
    const to = Math.min(this.firstRow + this.rows.length, total);
    return `Showing ${from}–${to} of ${total.toLocaleString()}`;
  }

  private rebuildChips(): void {
    const all: HmsFilterChip<number | null> = {
      label: 'All',
      value: null,
      count: this.categoryFilter == null && !this.search.trim() && !this.loading ? this.totalCount : null,
    };
    this.categoryChips = [
      all,
      ...this.categories.map((c) => ({
        label: c.name,
        value: c.id as number | null,
        count: this.categoryFilter === c.id && !this.search.trim() && !this.loading ? this.totalCount : null,
      })),
    ];
  }

  onSearchChange(value: string): void {
    this.search = value ?? '';
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.resetTable(), 300);
  }

  onCategoryChange(value: number | null | undefined): void {
    this.categoryFilter = value ?? null;
    this.resetTable();
  }

  clearFilters(): void {
    this.search = '';
    this.categoryFilter = null;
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

  private query(page: number, pageSize: number) {
    return this.api.getPaged({
      page,
      pageSize,
      search: this.search.trim() || undefined,
      serviceCategoryId: this.categoryFilter ?? undefined,
    });
  }

  get rows(): ClinicalService[] {
    return this.list.rows;
  }

  get totalCount(): number {
    return this.list.totalCount;
  }

  get loading(): boolean {
    return this.list.loading;
  }

  get errorMessage(): string | null {
    return this.list.errorMessage;
  }

  get tablePageSize(): number {
    return this.list.tablePageSize;
  }

  onLazyLoad(event: TableLazyLoadEvent): void {
    const { page, pageSize, first } = this.list.syncLazyEvent(event);
    this.firstRow = first;
    this.list.beginLoad();
    this.query(page, pageSize)
      .pipe(finalize(() => (this.list.loading = false)))
      .subscribe({
        next: (res) => {
          this.list.applySuccess(res.items, res.totalCount);
          this.rebuildChips();
          this.cdr.markForCheck();
        },
        error: () => {
          this.list.applyError('Unable to load services.');
          this.cdr.markForCheck();
        },
      });
  }

  reloadTable(): void {
    this.firstRow = 0;
    this.list.beginLoad();
    this.query(1, this.list.defaultPageSize)
      .pipe(finalize(() => (this.list.loading = false)))
      .subscribe({
        next: (res) => {
          this.list.applySuccess(res.items, res.totalCount);
          this.rebuildChips();
          this.cdr.markForCheck();
        },
        error: () => this.cdr.markForCheck(),
      });
  }

  openCreate(): void {
    void this.router.navigate(['/app/clinical/services/new']);
  }

  openEdit(row: ClinicalService): void {
    void this.router.navigate(['/app/clinical/services/edit', row.id]);
  }

  confirmDelete(row: ClinicalService): void {
    this.confirm.confirm({
      message: `<b>${escapeHtml(row.title)}</b> will be removed from the services catalog. This can't be undone.`,
      header: 'Delete service?',
      icon: 'pi pi-trash',
      acceptLabel: 'Delete service',
      rejectLabel: 'Cancel',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => {
        this.api.delete(row.id).subscribe({
          next: () => {
            this.messages.add({ severity: 'success', summary: 'Deleted', detail: 'Service removed.' });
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
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
