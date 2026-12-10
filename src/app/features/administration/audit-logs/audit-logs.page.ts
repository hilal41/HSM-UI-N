import { ChangeDetectorRef, Component, OnInit, ViewChild, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { Table, TableLazyLoadEvent, TableModule } from 'primeng/table';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { TooltipModule } from 'primeng/tooltip';
import { finalize } from 'rxjs';
import { ApplicationConfigurationApiService } from '../../../core/api/application-configuration-api.service';
import { PlatformApiService } from '../../../core/api/platform-api.service';
import type { AuditLog } from '../../../core/models/api-contracts';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import { HmsTableLoadingBodyComponent } from '../../../shared/components/hms-table-loading-body/hms-table-loading-body.component';
import {
  HmsFilterChip,
  HmsFilterChipsComponent,
} from '../../../shared/components/hms-filter-chips/hms-filter-chips.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';
import { apiErrorMessage, normalizeLazyPage, showCrudPaginator } from '../../../shared/utils/crud-page.state';
import { HmsDatePipe } from '../../../shared/pipes/hms-date.pipe';

type DatePreset = 'all' | 'today' | '7d' | '30d' | 'custom';

@Component({
  selector: 'app-audit-logs-page',
  imports: [
    HmsDatePipe,
    FormsModule,
    SurfacePanelComponent,
    HmsCrudEmptyStateComponent,
    HmsTableLoadingBodyComponent,
    TableModule,
    MessageModule,
    ButtonModule,
    InputTextModule,
    DatePickerModule,
    ToggleSwitchModule,
    DialogModule,
    TooltipModule,
    HmsFilterChipsComponent,
  ],
  templateUrl: './audit-logs.page.html',
  styleUrl: './audit-logs.page.scss',
})
export class AuditLogsPage implements OnInit {
  private readonly api = inject(PlatformApiService);
  private readonly settingsApi = inject(ApplicationConfigurationApiService);
  private readonly messages = inject(MessageService);
  private readonly cdr = inject(ChangeDetectorRef);

  rows: AuditLog[] = [];
  totalCount = 0;
  loading = false;
  errorMessage: string | null = null;
  readonly pageSize = 20;
  tablePageSize = this.pageSize;

  get showPaginator(): boolean {
    return showCrudPaginator(this.totalCount, this.tablePageSize);
  }

  @ViewChild('dt') private table?: Table;

  tableFirst = 0;
  datePreset: DatePreset = 'all';
  readonly datePresetChips: HmsFilterChip<DatePreset>[] = [
    { label: 'All time', value: 'all' },
    { label: 'Today', value: 'today' },
    { label: 'Last 7 days', value: '7d' },
    { label: 'Last 30 days', value: '30d' },
    { label: 'Custom range', value: 'custom' },
  ];

  detailRow: AuditLog | null = null;
  detailOpen = false;

  get countText(): string {
    if (this.totalCount === 0) return '0 entries';
    const from = this.tableFirst + 1;
    const to = Math.min(this.tableFirst + this.rows.length, this.totalCount);
    return 'Showing ' + from + '–' + to + ' of ' + this.totalCount.toLocaleString();
  }

  onDatePreset(value: DatePreset | null | undefined): void {
    this.datePreset = value ?? 'all';
    if (this.datePreset === 'custom') return; // pickers appear; user applies explicitly
    const today = new Date();
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    if (this.datePreset === 'all') {
      this.filterDateFrom = null;
      this.filterDateTo = null;
    } else {
      const days = this.datePreset === 'today' ? 0 : this.datePreset === '7d' ? 6 : 29;
      this.filterDateFrom = new Date(start.getFullYear(), start.getMonth(), start.getDate() - days);
      this.filterDateTo = start;
    }
    this.applyFilters();
  }

  hasChanges(row: AuditLog): boolean {
    return !!(row.oldValues?.trim() || row.newValues?.trim());
  }

  openDetail(row: AuditLog): void {
    this.detailRow = row;
    this.detailOpen = true;
  }

  prettyJson(value: string | null | undefined): string {
    if (!value?.trim()) return '—';
    try {
      return JSON.stringify(JSON.parse(value), null, 2);
    } catch {
      return value;
    }
  }

  filterEntityType = '';
  filterDateFrom: Date | null = null;
  filterDateTo: Date | null = null;

  get hasActiveFilter(): boolean {
    return (
      this.filterEntityType.trim().length > 0 ||
      this.filterDateFrom != null ||
      this.filterDateTo != null
    );
  }

  auditLogsEnabled = true;
  auditToggleLoading = false;
  auditToggleSaving = false;

  private lastLazy: TableLazyLoadEvent = { first: 0, rows: this.pageSize };

  ngOnInit(): void {
    this.loadAuditSetting();
  }

  onLazyLoad(event: TableLazyLoadEvent): void {
    this.lastLazy = event;
    this.fetch(event);
  }

  applyFilters(): void {
    if (this.table) this.table.first = 0;
    this.fetch({ ...this.lastLazy, first: 0 });
  }

  clearFilters(): void {
    this.filterEntityType = '';
    this.filterDateFrom = null;
    this.filterDateTo = null;
    this.datePreset = 'all';
    this.applyFilters();
  }

  onAuditToggle(enabled: boolean): void {
    const previous = this.auditLogsEnabled;
    this.auditLogsEnabled = enabled;
    this.auditToggleSaving = true;
    this.settingsApi
      .updateSettings({ auditLogsEnabled: enabled })
      .pipe(finalize(() => (this.auditToggleSaving = false)))
      .subscribe({
        next: (s) => {
          this.auditLogsEnabled = s.auditLogsEnabled;
          this.messages.add({
            severity: 'success',
            summary: s.auditLogsEnabled ? 'Audit logging on' : 'Audit logging off',
            detail: s.auditLogsEnabled
              ? 'New platform activity will be recorded.'
              : 'New platform activity will not be recorded.',
          });
          this.cdr.markForCheck();
        },
        error: (err: unknown) => {
          this.auditLogsEnabled = previous;
          this.messages.add({
            severity: 'error',
            summary: 'Update failed',
            detail: apiErrorMessage(err, 'Could not update audit logging.'),
          });
          this.cdr.markForCheck();
        },
      });
  }

  private loadAuditSetting(): void {
    this.auditToggleLoading = true;
    this.settingsApi
      .getSettings()
      .pipe(finalize(() => (this.auditToggleLoading = false)))
      .subscribe({
        next: (s) => {
          this.auditLogsEnabled = s.auditLogsEnabled;
          this.cdr.markForCheck();
        },
        error: () => {
          // Keep default on; list still works without the toggle.
          this.cdr.markForCheck();
        },
      });
  }

  private fetch(event: TableLazyLoadEvent): void {
    const { page, pageSize, first } = normalizeLazyPage(event, this.pageSize);
    this.tablePageSize = pageSize;
    this.tableFirst = first;
    this.loading = true;
    this.errorMessage = null;
    this.api
      .getAuditLogs(
        page,
        pageSize,
        this.filterEntityType.trim() || undefined,
        this.toIsoDate(this.filterDateFrom),
        this.toIsoDateEnd(this.filterDateTo),
      )
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (res) => {
          this.rows = res.items;
          this.totalCount = res.totalCount;
          this.cdr.markForCheck();
        },
        error: () => {
          this.errorMessage = 'Unable to load audit logs.';
          this.cdr.markForCheck();
        },
      });
  }

  private toIsoDate(d: Date | null): string | undefined {
    if (!d) return undefined;
    return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())).toISOString();
  }

  private toIsoDateEnd(d: Date | null): string | undefined {
    if (!d) return undefined;
    return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59)).toISOString();
  }
}
