import { ChangeDetectorRef, Component, inject, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { PaginatorModule, type PaginatorState } from 'primeng/paginator';
import { TableModule } from 'primeng/table';
import { forkJoin, finalize } from 'rxjs';
import { CheckupTemplatesApiService } from '../../../core/api/checkup-templates-api.service';
import type { CheckupTemplate } from '../../../core/models/api-contracts';
import { apiErrorDetail } from '../../../core/utils/api-error';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import {
  HmsFilterChipsComponent,
  type HmsFilterChip,
} from '../../../shared/components/hms-filter-chips/hms-filter-chips.component';
import { HmsTableLoadingBodyComponent } from '../../../shared/components/hms-table-loading-body/hms-table-loading-body.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';
import { HmsDatePipe } from '../../../shared/pipes/hms-date.pipe';

type TemplateSource = 'custom' | 'library';

interface SchemaInfo {
  sections: number;
  fields: number;
  description: string;
}

@Component({
  selector: 'app-checkup-templates-page',
  imports: [
    HmsDatePipe,
    FormsModule,
    SurfacePanelComponent,
    HmsCrudEmptyStateComponent,
    HmsFilterChipsComponent,
    HmsTableLoadingBodyComponent,
    MessageModule,
    ButtonModule,
    InputTextModule,
    PaginatorModule,
    TableModule,
  ],
  templateUrl: './checkup-templates.page.html',
  styleUrl: './checkup-templates.page.scss',
})
export class CheckupTemplatesPage implements OnInit, OnDestroy {
  private readonly api = inject(CheckupTemplatesApiService);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmationService);
  private readonly messages = inject(MessageService);
  private readonly cdr = inject(ChangeDetectorRef);

  libraryRows: CheckupTemplate[] = [];
  rows: CheckupTemplate[] = [];
  totalCount = 0;
  loadingStudio = true;
  errorMessage: string | null = null;
  pageSize = 10;
  page = 1;
  searchInput = '';
  /** Which list the table shows: hospital custom templates (paged) or the built-in library. */
  source: TemplateSource = 'custom';

  private firstLoad = true;
  private searchTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly schemaCache = new Map<string, SchemaInfo>();

  ngOnInit(): void {
    this.reloadStudio();
  }

  ngOnDestroy(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
  }

  get displayRows(): CheckupTemplate[] {
    return this.source === 'library' ? this.filteredLibrary() : this.rows;
  }

  get sourceChips(): HmsFilterChip<TemplateSource>[] {
    return [
      { label: 'Custom', value: 'custom', count: this.loadingStudio ? null : this.totalCount },
      { label: 'Library', value: 'library', count: this.loadingStudio ? null : this.filteredLibrary().length },
    ];
  }

  get countText(): string {
    if (this.loadingStudio && !this.displayRows.length) return '';
    if (this.source === 'library') {
      const n = this.filteredLibrary().length;
      return `${n} ${n === 1 ? 'template' : 'templates'}`;
    }
    const total = this.totalCount;
    if (total > this.rows.length) {
      const from = (this.page - 1) * this.pageSize + 1;
      return `Showing ${from}–${from + this.rows.length - 1} of ${total.toLocaleString()}`;
    }
    return `${total} ${total === 1 ? 'template' : 'templates'}`;
  }

  get noMatchTitle(): string {
    return `No templates match “${this.searchInput.trim()}”`;
  }

  reloadStudio(): void {
    this.loadingStudio = true;
    this.errorMessage = null;
    forkJoin({
      library: this.api.getLibrary(),
      page: this.api.getPaged({ page: this.page, pageSize: this.pageSize, search: this.searchTerm() }),
    })
      .pipe(finalize(() => (this.loadingStudio = false)))
      .subscribe({
        next: ({ library, page: p }) => {
          this.libraryRows = Array.isArray(library) ? library : [];
          this.rows = Array.isArray(p.items) ? p.items : [];
          this.totalCount = p.totalCount ?? 0;
          // First visit with no custom templates yet: show the library so there is something to start from.
          if (this.firstLoad && this.totalCount === 0 && this.libraryRows.length > 0 && !this.searchTerm()) {
            this.source = 'library';
          }
          this.firstLoad = false;
          this.cdr.markForCheck();
        },
        error: () => {
          this.errorMessage = 'Unable to load checkup templates.';
          this.cdr.markForCheck();
        },
      });
  }

  filteredLibrary(): CheckupTemplate[] {
    const rows = Array.isArray(this.libraryRows) ? this.libraryRows : [];
    const s = this.searchInput.trim().toLowerCase();
    if (!s) return rows;
    return rows.filter((r) => r.code.toLowerCase().includes(s) || r.name.toLowerCase().includes(s));
  }

  schemaInfo(row: CheckupTemplate): SchemaInfo {
    const json = row.schemaJson?.trim() ?? '';
    const cached = this.schemaCache.get(json);
    if (cached) return cached;
    const info: SchemaInfo = { sections: 0, fields: 0, description: '' };
    if (json) {
      try {
        const o = JSON.parse(json) as { sections?: { fields?: unknown[] }[]; description?: unknown };
        const sections = Array.isArray(o?.sections) ? o.sections : [];
        info.sections = sections.length;
        info.fields = sections.reduce((n, s) => n + (Array.isArray(s?.fields) ? s.fields.length : 0), 0);
        info.description = typeof o?.description === 'string' ? o.description.trim() : '';
      } catch {
        /* malformed layout — show zeros */
      }
    }
    this.schemaCache.set(json, info);
    return info;
  }

  loadPage(page: number, pageSize?: number): void {
    if (pageSize != null) this.pageSize = pageSize;
    this.page = page;
    this.loadingStudio = true;
    this.errorMessage = null;
    this.api
      .getPaged({ page, pageSize: this.pageSize, search: this.searchTerm() })
      .pipe(finalize(() => (this.loadingStudio = false)))
      .subscribe({
        next: (res) => {
          this.rows = Array.isArray(res.items) ? res.items : [];
          this.totalCount = res.totalCount ?? 0;
          this.cdr.markForCheck();
        },
        error: () => {
          this.errorMessage = 'Unable to load custom templates.';
          this.cdr.markForCheck();
        },
      });
  }

  private searchTerm(): string | undefined {
    const t = this.searchInput.trim();
    return t || undefined;
  }

  onPageChange(event: PaginatorState): void {
    const rows = event.rows ?? this.pageSize;
    const first = event.first ?? 0;
    const page = Math.floor(first / rows) + 1;
    this.loadPage(page, rows);
  }

  onSearchChange(value: string): void {
    this.searchInput = value ?? '';
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.applySearch(), 350);
  }

  onSourceChange(value: TemplateSource): void {
    this.source = value ?? 'custom';
  }

  applySearch(): void {
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
      this.searchTimer = null;
    }
    this.loadPage(1);
  }

  clearSearch(): void {
    this.searchInput = '';
    this.applySearch();
  }

  openCreate(): void {
    void this.router.navigate(['/app/clinical/checkup-templates/new']);
  }

  openEdit(row: CheckupTemplate): void {
    void this.router.navigate(['/app/clinical/checkup-templates/edit', row.id]);
  }

  duplicateAsCustom(row: CheckupTemplate): void {
    void this.router.navigate(['/app/clinical/checkup-templates/new'], {
      queryParams: { from: row.id },
    });
  }

  confirmDelete(row: CheckupTemplate): void {
    if (row.isBuiltIn) return;
    this.confirm.confirm({
      message: `<b>${escapeHtml(row.name)}</b> will be removed from your custom templates. This can't be undone.`,
      header: 'Delete template?',
      icon: 'pi pi-trash',
      acceptLabel: 'Delete template',
      rejectLabel: 'Cancel',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => {
        this.api.delete(row.id).subscribe({
          next: () => {
            this.messages.add({ severity: 'success', summary: 'Deleted', detail: 'Template removed.' });
            this.reloadStudio();
          },
          error: (err: unknown) => {
            this.messages.add({
              severity: 'error',
              summary: 'Error',
              detail: apiErrorDetail(err, 'Delete failed.'),
            });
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
