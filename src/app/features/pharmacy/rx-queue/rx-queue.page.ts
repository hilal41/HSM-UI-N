import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { catchError, finalize, of } from 'rxjs';
import { PharmacyApiService } from '../../../core/api/pharmacy-api.service';
import type { PhrmyDashboard, PhrmyRxQueueItem } from '../../../core/models/api-contracts';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import { HmsStatCardsComponent, type HmsStatCard } from '../../../shared/components/hms-stat-cards/hms-stat-cards.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';
import { showCrudPaginator } from '../../../shared/utils/crud-page.state';
import { HmsDatePipe } from '../../../shared/pipes/hms-date.pipe';

@Component({
  selector: 'app-pharmacy-rx-queue-page',
  imports: [
    HmsDatePipe,
    FormsModule,
    SurfacePanelComponent,
    HmsCrudEmptyStateComponent,
    HmsStatCardsComponent,
    TableModule,
    ButtonModule,
    InputTextModule,
  ],
  templateUrl: './rx-queue.page.html',
  styles: `
    .rxq-body {
      gap: 8px;
    }
  `,
})
export class PharmacyRxQueuePage implements OnInit {
  private readonly api = inject(PharmacyApiService);
  private readonly router = inject(Router);
  private readonly messages = inject(MessageService);
  private readonly cdr = inject(ChangeDetectorRef);

  rows: PhrmyRxQueueItem[] = [];
  totalCount = 0;
  loading = false;
  searchInput = '';
  readonly pageSize = 20;
  tablePageSize = this.pageSize;

  /** Today's pharmacy summary for the KPI row (null until loaded / on failure). */
  private summary: PhrmyDashboard | null = null;
  private queueLoaded = false;

  get stats(): HmsStatCard[] {
    const d = this.summary;
    if (!d || !this.queueLoaded) return [];
    const searching = !!this.searchInput.trim();
    const waiting = searching ? d.pendingRxCount : this.totalCount;
    return [
      {
        label: 'Waiting',
        value: waiting,
        note: waiting === 0 ? 'Queue clear' : 'Prescriptions to dispense',
        tone: waiting === 0 ? 'ok' : 'warn',
      },
      {
        label: 'Sales today',
        value: d.todaySalesCount,
        note: `${(d.todaySalesTotal ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} total`,
        tone: 'ok',
      },
      {
        label: 'Low stock',
        value: d.lowStockCount,
        note: 'Below reorder level',
        tone: d.lowStockCount > 0 ? 'bad' : 'ok',
      },
      {
        label: 'Expiring soon',
        value: d.expiringSoonCount,
        note: 'Batches nearing expiry',
        tone: d.expiringSoonCount > 0 ? 'warn' : 'ok',
      },
    ];
  }

  ngOnInit(): void {
    this.api
      .getDashboard('today')
      .pipe(catchError(() => of(null)))
      .subscribe((d) => {
        this.summary = d;
        this.cdr.markForCheck();
      });
  }

  clearSearch(): void {
    this.searchInput = '';
    this.onLazyLoad({ first: 0, rows: this.tablePageSize });
  }

  viewSales(): void {
    void this.router.navigate(['/app/pharmacy/sales']);
  }

  walkIn(): void {
    void this.router.navigate(['/app/pharmacy/dispense']);
  }

  get showPaginator(): boolean {
    return showCrudPaginator(this.totalCount, this.tablePageSize);
  }

  onLazyLoad(event: TableLazyLoadEvent): void {
    const rows = event.rows ?? this.pageSize;
    this.tablePageSize = rows;
    const page = Math.floor((event.first ?? 0) / rows) + 1;
    this.loading = true;
    this.api
      .getRxQueue({ page, pageSize: rows, search: this.searchInput.trim() || undefined })
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (res) => {
          this.rows = res.items;
          this.totalCount = res.totalCount;
          this.queueLoaded = true;
          this.cdr.markForCheck();
        },
        error: () =>
          this.messages.add({ severity: 'error', summary: 'Rx queue', detail: 'Could not load queue.' }),
      });
  }

  dispense(row: PhrmyRxQueueItem): void {
    void this.router.navigate(['/app/pharmacy/dispense'], {
      queryParams: {
        checkupId: row.checkupId,
        visitId: row.patientVisitId,
        patientId: row.patientId,
      },
    });
  }
}
