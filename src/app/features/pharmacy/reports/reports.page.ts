import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { catchError, finalize, of } from 'rxjs';
import { PharmacyApiService } from '../../../core/api/pharmacy-api.service';
import type {
  PhrmyBatch,
  PhrmySalesReportRow,
  PhrmyStockMovementReportRow,
  PhrmyStockRow,
} from '../../../core/models/api-contracts';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import {
  HmsFilterChipsComponent,
  type HmsFilterChip,
} from '../../../shared/components/hms-filter-chips/hms-filter-chips.component';
import { HmsStatCardsComponent, type HmsStatCard } from '../../../shared/components/hms-stat-cards/hms-stat-cards.component';
import { HmsTableLoadingBodyComponent } from '../../../shared/components/hms-table-loading-body/hms-table-loading-body.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';
import { downloadCsv } from '../../reports/csv-export.util';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { branchTodayYmd } from '../../../shared/utils/branch-calendar-date.util';
import { HmsDatePipe } from '../../../shared/pipes/hms-date.pipe';

type ReportTab = 'expiry' | 'low' | 'sales' | 'movements';

const DAY_MS = 86400000;

@Component({
  selector: 'app-pharmacy-reports-page',
  imports: [
    HmsDatePipe,
    DatePipe,
    DecimalPipe,
    FormsModule,
    SurfacePanelComponent,
    HmsStatCardsComponent,
    HmsFilterChipsComponent,
    HmsCrudEmptyStateComponent,
    HmsTableLoadingBodyComponent,
    TableModule,
    TagModule,
    SelectModule,
    ButtonModule,
    InputTextModule,
  ],
  templateUrl: './reports.page.html',
})
export class PharmacyReportsPage implements OnInit {
  private readonly api = inject(PharmacyApiService);
  private readonly session = inject(AuthSessionService);
  private readonly messages = inject(MessageService);
  private readonly cdr = inject(ChangeDetectorRef);

  tab: ReportTab = 'expiry';
  loading = false;
  statsLoading = true;
  search = '';
  expiring: PhrmyBatch[] = [];
  lowStock: PhrmyStockRow[] = [];
  sales: PhrmySalesReportRow[] = [];
  movements: PhrmyStockMovementReportRow[] = [];
  /** On-hand value at cost across all batches (null when unavailable). */
  stockValue: number | null = null;
  stockBatchCount = 0;
  from = branchTodayYmd(this.session.branchTimeZone(), -7);
  to = branchTodayYmd(this.session.branchTimeZone());

  readonly expiryWindows = [
    { label: 'Next 30 days', value: 30 },
    { label: 'Next 60 days', value: 60 },
    { label: 'Next 90 days', value: 90 },
    { label: 'Next 180 days', value: 180 },
  ];
  expiryDays = 90;

  private loaded = { expiry: false, low: false, sales: false, movements: false };

  ngOnInit(): void {
    this.statsLoading = true;
    this.loadExpiry();
    this.loadLow(false);
    this.loadSales(false);
    this.api
      .getBatches()
      .pipe(catchError(() => of(null)))
      .subscribe((batches) => {
        if (batches) {
          const withStock = batches.filter((b) => b.qtyOnHand > 0);
          this.stockValue = withStock.reduce((s, b) => s + b.qtyOnHand * (b.unitCost || 0), 0);
          this.stockBatchCount = withStock.length;
        }
        this.statsLoading = false;
        this.cdr.markForCheck();
      });
  }

  // ── Derived ────────────────────────────────────────────────────────────────

  private matches(name: string | null | undefined): boolean {
    const q = this.search.trim().toLowerCase();
    return !q || (name ?? '').toLowerCase().includes(q);
  }

  get expiryRows(): PhrmyBatch[] {
    return this.expiring.filter((r) => this.matches(r.medicineName));
  }

  get lowRows(): PhrmyStockRow[] {
    return this.lowStock.filter((r) => this.matches(r.medicineName) || this.matches(r.medicineCode));
  }

  get movementRows(): PhrmyStockMovementReportRow[] {
    return this.movements.filter((r) => this.matches(r.medicineName));
  }

  get salesTotal(): number {
    return this.sales.reduce((s, r) => s + (r.total || 0), 0);
  }

  get salesCount(): number {
    return this.sales.reduce((s, r) => s + (r.saleCount || 0), 0);
  }

  get expiringValue(): number {
    return this.expiring.reduce((s, b) => s + b.qtyOnHand * (b.unitCost || 0), 0);
  }

  get tabChips(): HmsFilterChip<ReportTab>[] {
    return [
      { label: 'Expiring', value: 'expiry', count: this.loaded.expiry ? this.expiring.length : null },
      { label: 'Low stock', value: 'low', count: this.loaded.low ? this.lowStock.length : null },
      { label: 'Sales', value: 'sales' },
      { label: 'Movements', value: 'movements' },
    ];
  }

  get stats(): HmsStatCard[] {
    const money = (n: number) => n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return [
      {
        label: `Expiring ≤ ${this.expiryDays} d`,
        value: this.loaded.expiry ? this.expiring.length : '—',
        note: this.loaded.expiry ? `${money(this.expiringValue)} at cost` : null,
        tone: this.expiring.length > 0 ? 'warn' : 'ok',
      },
      {
        label: 'Low stock',
        value: this.loaded.low ? this.lowStock.length : '—',
        note: 'Below reorder level',
        tone: this.lowStock.length > 0 ? 'bad' : 'ok',
      },
      {
        label: 'Sales (range)',
        value: this.loaded.sales ? money(this.salesTotal) : '—',
        note: this.loaded.sales ? `${this.salesCount.toLocaleString()} sales · ${this.from} → ${this.to}` : null,
        tone: 'ok',
      },
      {
        label: 'Stock value',
        value: this.stockValue != null ? money(this.stockValue) : '—',
        note: this.stockValue != null ? `At cost · ${this.stockBatchCount.toLocaleString()} batches` : null,
        tone: 'neutral',
      },
    ];
  }

  get countText(): string {
    if (this.loading) return 'Loading…';
    switch (this.tab) {
      case 'expiry':
        return `${this.expiryRows.length} ${this.expiryRows.length === 1 ? 'batch' : 'batches'}`;
      case 'low':
        return `${this.lowRows.length} ${this.lowRows.length === 1 ? 'medicine' : 'medicines'}`;
      case 'sales':
        return `${this.sales.length} ${this.sales.length === 1 ? 'day' : 'days'}`;
      default:
        return `${this.movementRows.length} ${this.movementRows.length === 1 ? 'movement' : 'movements'}`;
    }
  }

  daysLeft(expiry: string): number {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const d = new Date(expiry.slice(0, 10) + 'T00:00:00');
    return Math.round((d.getTime() - today.getTime()) / DAY_MS);
  }

  shortfall(r: PhrmyStockRow): number {
    return Math.max(0, (r.reorderLevel ?? 0) - r.qtyOnHand);
  }

  // ── Loading ────────────────────────────────────────────────────────────────

  setTab(tab: ReportTab): void {
    if (!tab || tab === this.tab) return;
    this.tab = tab;
    if (tab === 'expiry') this.loadExpiry();
    else if (tab === 'low') this.loadLow();
    else if (tab === 'sales') this.loadSales();
    else this.loadMovements();
  }

  reloadRange(): void {
    if (this.tab === 'sales') this.loadSales();
    else if (this.tab === 'movements') this.loadMovements();
  }

  loadExpiry(): void {
    this.loading = this.tab === 'expiry';
    this.api
      .getExpiring(this.expiryDays)
      .pipe(finalize(() => this.done()))
      .subscribe({
        next: (rows) => {
          this.expiring = [...rows].sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
          this.loaded.expiry = true;
        },
        error: () => this.fail('Expiry report failed.'),
      });
  }

  loadLow(showLoading = true): void {
    if (showLoading) this.loading = true;
    this.api
      .getLowStock()
      .pipe(finalize(() => this.done()))
      .subscribe({
        next: (rows) => {
          this.lowStock = rows;
          this.loaded.low = true;
        },
        error: () => this.fail('Low stock report failed.'),
      });
  }

  loadSales(showLoading = true): void {
    if (showLoading) this.loading = true;
    this.api
      .getSalesReport(this.from, this.to)
      .pipe(finalize(() => this.done()))
      .subscribe({
        next: (rows) => {
          this.sales = rows;
          this.loaded.sales = true;
        },
        error: () => this.fail('Sales report failed.'),
      });
  }

  loadMovements(): void {
    this.loading = true;
    this.api
      .getStockMovements(this.from, this.to)
      .pipe(finalize(() => this.done()))
      .subscribe({
        next: (rows) => {
          this.movements = rows;
          this.loaded.movements = true;
        },
        error: () => this.fail('Stock movement report failed.'),
      });
  }

  private done(): void {
    this.loading = false;
    this.cdr.markForCheck();
  }

  private fail(detail: string): void {
    this.messages.add({ severity: 'error', summary: 'Reports', detail });
  }

  // ── Export / print ─────────────────────────────────────────────────────────

  exportCsv(): void {
    switch (this.tab) {
      case 'expiry':
        if (!this.expiryRows.length) return this.nothingToExport();
        downloadCsv(
          `pharmacy-expiring-${this.expiryDays}d`,
          ['Medicine', 'Batch', 'Expiry', 'Days left', 'Qty', 'Unit cost', 'Value'],
          this.expiryRows.map((r) => [
            r.medicineName,
            r.batchNumber,
            r.expiryDate.slice(0, 10),
            this.daysLeft(r.expiryDate),
            r.qtyOnHand,
            r.unitCost,
            (r.qtyOnHand * (r.unitCost || 0)).toFixed(2),
          ]),
        );
        return;
      case 'low':
        if (!this.lowRows.length) return this.nothingToExport();
        downloadCsv(
          'pharmacy-low-stock',
          ['Code', 'Medicine', 'Unit', 'On hand', 'Reorder level', 'Shortfall'],
          this.lowRows.map((r) => [
            r.medicineCode,
            r.medicineName,
            r.unit ?? '',
            r.qtyOnHand,
            r.reorderLevel ?? '',
            r.reorderLevel != null ? this.shortfall(r) : '',
          ]),
        );
        return;
      case 'sales':
        if (!this.sales.length) return this.nothingToExport();
        downloadCsv(
          `pharmacy-sales-${this.from}-to-${this.to}`,
          ['Date', 'Sales', 'Total'],
          this.sales.map((r) => [r.date.slice(0, 10), r.saleCount, r.total]),
        );
        return;
      default:
        if (!this.movementRows.length) return this.nothingToExport();
        downloadCsv(
          `pharmacy-stock-movements-${this.from}-to-${this.to}`,
          ['When', 'Medicine', 'Batch', 'Type', 'Qty', 'Reference', 'Notes'],
          this.movementRows.map((r) => [
            r.createdAt,
            r.medicineName,
            r.batchNumber,
            r.movementType,
            r.qty,
            r.refType ? `${r.refType}${r.refId ? ' #' + r.refId : ''}` : '',
            r.notes ?? '',
          ]),
        );
    }
  }

  private nothingToExport(): void {
    this.messages.add({ severity: 'info', summary: 'Export', detail: 'Nothing to export.' });
  }

  print(): void {
    window.print();
  }
}
