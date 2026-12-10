import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { catchError, finalize, of } from 'rxjs';
import { PharmacyApiService } from '../../../core/api/pharmacy-api.service';
import type { PhrmyBatch, PhrmyStockRow } from '../../../core/models/api-contracts';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import {
  HmsFilterChipsComponent,
  type HmsFilterChip,
} from '../../../shared/components/hms-filter-chips/hms-filter-chips.component';
import { HmsTableLoadingBodyComponent } from '../../../shared/components/hms-table-loading-body/hms-table-loading-body.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';
import { showCrudPaginator } from '../../../shared/utils/crud-page.state';
import { downloadCsv } from '../../reports/csv-export.util';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { branchTodayYmd } from '../../../shared/utils/branch-calendar-date.util';
import { HmsDatePipe } from '../../../shared/pipes/hms-date.pipe';

/**
 * Per-medicine figures shown beside the quantity. They are computed by the API now — the screen
 * used to download every batch in the store on every page load to work them out in the browser.
 */
interface BatchAggregate {
  /** Batches with stock on hand. */
  count: number;
  /** Earliest expiry among sellable batches. */
  nearestExpiry: string | null;
  expiringSoon: boolean;
  /** On-hand value at cost. */
  value: number;
}

@Component({
  selector: 'app-pharmacy-stock-page',
  imports: [
    HmsDatePipe,
    DatePipe,
    DecimalPipe,
    FormsModule,
    SurfacePanelComponent,
    HmsCrudEmptyStateComponent,
    HmsFilterChipsComponent,
    HmsTableLoadingBodyComponent,
    TableModule,
    ButtonModule,
    DialogModule,
    InputTextModule,
    InputNumberModule,
    TagModule,
  ],
  templateUrl: './stock.page.html',
  styles: `
    .stock-expiring {
      font-weight: 600;
      color: var(--hms-warn-text, #b45309);
    }
  `,
})
export class PharmacyStockPage implements OnInit {
  private readonly api = inject(PharmacyApiService);
  private readonly session = inject(AuthSessionService);
  private readonly messages = inject(MessageService);
  private readonly cdr = inject(ChangeDetectorRef);

  rows: PhrmyStockRow[] = [];
  totalCount = 0;
  loading = false;
  exporting = false;
  searchInput = '';
  appliedSearch = '';
  lowStockOnly = false;
  first = 0;
  readonly pageSize = 20;
  tablePageSize = this.pageSize;

  /** Totals for the chips (unfiltered by the chip itself, filtered by the applied search). */
  allCount: number | null = null;
  lowCount: number | null = null;

  /** Per-medicine batch aggregates (count, nearest expiry, value at cost), keyed by medicine. */
  batchAgg = new Map<number, BatchAggregate>();
  batchesLoaded = false;
  /** Cost and sale value of everything on the shelves. */
  stockValueCost = 0;
  stockValueSale = 0;
  expiredStockValue = 0;

  get showPaginator(): boolean {
    return showCrudPaginator(this.totalCount, this.tablePageSize);
  }

  get chips(): HmsFilterChip<string>[] {
    return [
      { label: 'All', value: 'all', count: this.allCount },
      { label: 'Low', value: 'low', count: this.lowCount },
    ];
  }

  get countText(): string {
    if (this.loading && this.totalCount === 0) return 'Loading…';
    if (this.totalCount === 0) return '0 medicines';
    const from = this.first + 1;
    const to = Math.min(this.first + this.rows.length, this.totalCount);
    return `Showing ${from}–${to} of ${this.totalCount.toLocaleString()}`;
  }

  batches: PhrmyBatch[] = [];
  batchesOpen = false;
  selectedMedicineName = '';
  adjustOpen = false;
  adjustBatchId: number | null = null;
  adjustBatchNo = '';
  adjustQty = 0;
  adjustReason = '';
  adjusting = false;
  adjustTried = false;

  ngOnInit(): void {
    this.loadStockValue();
    this.loadChipCounts();
  }

  reload(): void {
    this.first = 0;
    this.onLazyLoad({ first: 0, rows: this.tablePageSize });
    this.loadChipCounts();
  }

  onChip(value: unknown): void {
    this.lowStockOnly = value === 'low';
    this.first = 0;
    this.onLazyLoad({ first: 0, rows: this.tablePageSize });
  }

  clearFilters(): void {
    this.searchInput = '';
    this.lowStockOnly = false;
    this.reload();
  }

  onLazyLoad(event: TableLazyLoadEvent): void {
    const rows = event.rows ?? this.pageSize;
    this.tablePageSize = rows;
    this.first = event.first ?? 0;
    const page = Math.floor(this.first / rows) + 1;
    this.appliedSearch = this.searchInput.trim();
    this.loading = true;
    this.api
      .getStock({
        page,
        pageSize: rows,
        search: this.appliedSearch || undefined,
        lowStockOnly: this.lowStockOnly,
      })
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (res) => {
          this.rows = res.items;
          this.totalCount = res.totalCount;
          this.applyRowAggregates(res.items);
          if (this.lowStockOnly) this.lowCount = res.totalCount;
          else this.allCount = res.totalCount;
          this.cdr.markForCheck();
        },
        error: () =>
          this.messages.add({ severity: 'error', summary: 'Stock', detail: 'Could not load stock.' }),
      });
  }

  private loadChipCounts(): void {
    const search = this.searchInput.trim() || undefined;
    const fail = () => of(null);
    this.api
      .getStock({ page: 1, pageSize: 1, search })
      .pipe(catchError(fail))
      .subscribe((res) => {
        this.allCount = res?.totalCount ?? null;
        this.cdr.markForCheck();
      });
    this.api
      .getStock({ page: 1, pageSize: 1, search, lowStockOnly: true })
      .pipe(catchError(fail))
      .subscribe((res) => {
        this.lowCount = res?.totalCount ?? null;
        this.cdr.markForCheck();
      });
  }

  /**
   * Fills the aggregate map from the rows the API just returned. No extra request, and the figures
   * cover the whole store rather than whatever the browser managed to download.
   */
  private applyRowAggregates(rows: PhrmyStockRow[]): void {
    const soonIso = branchTodayYmd(this.session.branchTimeZone(), 90);
    const map = new Map<number, BatchAggregate>(this.batchAgg);
    for (const r of rows) {
      const nearest = r.nearestExpiry ? r.nearestExpiry.slice(0, 10) : null;
      map.set(r.medicineId, {
        count: r.batchCount ?? 0,
        nearestExpiry: nearest,
        expiringSoon: !!nearest && nearest <= soonIso,
        value: r.stockValueCost ?? 0,
      });
    }
    this.batchAgg = map;
    this.batchesLoaded = true;
  }

  /** Store-wide stock value for the page header. */
  private loadStockValue(): void {
    this.api
      .getStockValue()
      .pipe(catchError(() => of(null)))
      .subscribe((res) => {
        this.stockValueCost = res?.stockValueCost ?? 0;
        this.stockValueSale = res?.stockValueSale ?? 0;
        this.expiredStockValue = res?.expiredStockValue ?? 0;
        this.cdr.markForCheck();
      });
  }

  /** Exports every row matching the current search / chip (up to 1,000). */
  exportCsv(): void {
    this.exporting = true;
    this.api
      .getStock({
        page: 1,
        pageSize: 1000,
        search: this.appliedSearch || undefined,
        lowStockOnly: this.lowStockOnly,
      })
      .pipe(finalize(() => (this.exporting = false)))
      .subscribe({
        next: (res) => {
          if (!res.items.length) {
            this.messages.add({ severity: 'info', summary: 'Export', detail: 'No stock to export.' });
            return;
          }
          downloadCsv(
            'pharmacy-stock',
            [
              'Code',
              'Medicine',
              'Unit',
              'Batches',
              'Nearest expiry',
              'On hand',
              'Sellable',
              'Expired',
              'Reorder level',
              'Value at cost',
              'Value at sale price',
              'Status',
            ],
            res.items.map((r) => [
              r.medicineCode,
              r.medicineName,
              r.unit ?? '',
              r.batchCount ?? '',
              r.nearestExpiry?.slice(0, 10) ?? '',
              r.qtyOnHand,
              r.qtyDispensable ?? '',
              r.qtyExpired ?? '',
              r.reorderLevel ?? '',
              (r.stockValueCost ?? 0).toFixed(2),
              (r.stockValueSale ?? 0).toFixed(2),
              r.qtyOnHand <= 0 ? 'Out of stock' : r.isLowStock ? 'Low' : 'OK',
            ]),
          );
        },
        error: () =>
          this.messages.add({ severity: 'error', summary: 'Export', detail: 'Could not export stock.' }),
      });
  }

  openBatches(row: PhrmyStockRow): void {
    this.selectedMedicineName = row.medicineName;
    this.api.getBatches(row.medicineId).subscribe({
      next: (batches) => {
        this.batches = batches;
        this.batchesOpen = true;
        this.cdr.markForCheck();
      },
      error: () =>
        this.messages.add({ severity: 'error', summary: 'Stock', detail: 'Could not load batches.' }),
    });
  }

  openAdjust(batch: PhrmyBatch): void {
    this.adjustBatchId = batch.id;
    this.adjustBatchNo = batch.batchNumber;
    this.adjustQty = 0;
    this.adjustReason = '';
    this.adjustTried = false;
    this.adjustOpen = true;
  }

  saveAdjust(): void {
    this.adjustTried = true;
    if (this.adjustBatchId == null || !this.adjustReason.trim() || !this.adjustQty) return;
    this.adjusting = true;
    this.api
      .adjustStock({ batchId: this.adjustBatchId, qtyDelta: this.adjustQty, reason: this.adjustReason.trim() })
      .pipe(finalize(() => (this.adjusting = false)))
      .subscribe({
        next: () => {
          this.adjustOpen = false;
          this.batchesOpen = false;
          this.messages.add({ severity: 'success', summary: 'Stock', detail: 'Adjusted.' });
          this.first = 0;
          this.onLazyLoad({ first: 0, rows: this.tablePageSize });
          this.loadChipCounts();
          this.loadStockValue();
        },
        error: (err) =>
          this.messages.add({
            severity: 'error',
            summary: 'Stock',
            detail: err?.error?.message ?? 'Adjustment failed.',
          }),
      });
  }
}
