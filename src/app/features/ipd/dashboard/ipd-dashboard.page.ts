import { NgClass } from '@angular/common';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { TableModule } from 'primeng/table';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import { AdmissionsApiService } from '../../../core/api/admissions-api.service';
import { IpdApiService } from '../../../core/api/ipd-api.service';
import { WardsApiService } from '../../../core/api/wards-api.service';
import type { ActiveInpatient, IpdDashboard, Ward } from '../../../core/models/api-contracts';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import {
  HmsFilterChipsComponent,
  type HmsFilterChip,
} from '../../../shared/components/hms-filter-chips/hms-filter-chips.component';
import { HmsStatCardsComponent, type HmsStatCard } from '../../../shared/components/hms-stat-cards/hms-stat-cards.component';
import { HmsStatePanelComponent } from '../../../shared/components/hms-state-panel/hms-state-panel.component';
import { HmsTableLoadingBodyComponent } from '../../../shared/components/hms-table-loading-body/hms-table-loading-body.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';

type GroupBy = 'ward' | 'department';

interface OccupancyRow {
  key: string;
  name: string;
  sub: string;
  department: string;
  beds: number;
  occupied: number;
  available: number;
  /** Beds neither occupied nor available (e.g. maintenance). */
  unavailable: number;
  percent: number;
}

@Component({
  selector: 'app-ipd-dashboard-page',
  imports: [
    NgClass,
    FormsModule,
    RouterLink,
    ButtonModule,
    InputTextModule,
    TableModule,
    SurfacePanelComponent,
    HmsStatCardsComponent,
    HmsFilterChipsComponent,
    HmsCrudEmptyStateComponent,
    HmsStatePanelComponent,
    HmsTableLoadingBodyComponent,
  ],
  templateUrl: './ipd-dashboard.page.html',
  styleUrl: './ipd-dashboard.page.scss',
})
export class IpdDashboardPage implements OnInit {
  private readonly api = inject(IpdApiService);
  private readonly wardsApi = inject(WardsApiService);
  private readonly admissionsApi = inject(AdmissionsApiService);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);

  loading = true;
  errorMessage: string | null = null;
  stats: HmsStatCard[] = [];
  search = '';
  groupBy: GroupBy = 'ward';
  /** Ward / admission lists failed (KPIs may still be shown). */
  tableError = false;

  readonly groupChips: HmsFilterChip<GroupBy>[] = [
    { label: 'By ward', value: 'ward' },
    { label: 'By department', value: 'department' },
  ];

  private wardRows: OccupancyRow[] = [];
  private departmentRows: OccupancyRow[] = [];

  get rows(): OccupancyRow[] {
    return this.groupBy === 'ward' ? this.wardRows : this.departmentRows;
  }

  get filteredRows(): OccupancyRow[] {
    const q = this.search.trim().toLowerCase();
    if (!q) return this.rows;
    return this.rows.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.department.toLowerCase().includes(q) ||
        r.sub.toLowerCase().includes(q),
    );
  }

  get countText(): string {
    const n = this.filteredRows.length;
    const total = this.rows.length;
    const noun = this.groupBy === 'ward' ? 'ward' : 'department';
    const plural = (x: number) => `${noun}${x === 1 ? '' : 's'}`;
    return n === total ? `${n} ${plural(n)}` : `${n} of ${total} ${plural(total)}`;
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.errorMessage = null;
    forkJoin({
      ipd: this.api.getDashboard(),
      wards: this.wardsApi.getPaged(undefined, 1, 200).pipe(catchError(() => of(null))),
      active: this.admissionsApi.getActive().pipe(catchError(() => of(null))),
    })
      .pipe(
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: ({ ipd, wards, active }) => {
          this.stats = this.buildStats(ipd);
          this.tableError = wards == null || active == null;
          this.buildRows(wards ?? [], active ?? []);
        },
        error: () => {
          this.errorMessage = 'IPD figures could not be loaded. Check your connection and try again.';
        },
      });
  }

  occupancyPillClass(percent: number): string {
    if (percent >= 95) return 'hms-pill--bad';
    if (percent >= 80) return 'hms-pill--warn';
    return 'hms-pill--ok';
  }

  goToWards(): void {
    void this.router.navigate(['/app/ipd/wards']);
  }

  private buildStats(d: IpdDashboard): HmsStatCard[] {
    const occupied = Math.max(0, d.bedsTotal - d.bedsAvailable);
    return [
      {
        label: 'Occupancy',
        value: `${occupied} / ${d.bedsTotal}`,
        note: `${d.occupancyPercent}% · ${d.bedsAvailable} available`,
        tone: d.bedsTotal > 0 && d.bedsAvailable === 0 ? 'bad' : 'neutral',
      },
      { label: 'Admissions today', value: d.admissionsToday, note: 'New admissions', tone: 'ok' },
      { label: 'Discharges today', value: d.dischargesToday, note: 'Completed today', tone: 'neutral' },
      { label: 'Active inpatients', value: d.activeInpatients, note: 'Currently admitted', tone: 'neutral' },
    ];
  }

  private buildRows(wards: Ward[], active: ActiveInpatient[]): void {
    const occupiedByWard = new Map<number, number>();
    for (const a of active) occupiedByWard.set(a.wardId, (occupiedByWard.get(a.wardId) ?? 0) + 1);

    this.wardRows = wards.map((w) =>
      this.toRow(
        `w-${w.id}`,
        w.name,
        w.wardCode,
        w.departmentName ?? '',
        w.bedCount,
        occupiedByWard.get(w.id) ?? 0,
        w.availableBedCount,
      ),
    );

    const byDept = new Map<string, { beds: number; occupied: number; available: number; wards: number }>();
    for (const w of wards) {
      const key = w.departmentName ?? '—';
      const agg = byDept.get(key) ?? { beds: 0, occupied: 0, available: 0, wards: 0 };
      agg.beds += w.bedCount;
      agg.occupied += occupiedByWard.get(w.id) ?? 0;
      agg.available += w.availableBedCount;
      agg.wards += 1;
      byDept.set(key, agg);
    }
    this.departmentRows = [...byDept.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([name, agg]) =>
        this.toRow(
          `d-${name}`,
          name,
          `${agg.wards} ward${agg.wards === 1 ? '' : 's'}`,
          name,
          agg.beds,
          agg.occupied,
          agg.available,
        ),
      );
  }

  private toRow(
    key: string,
    name: string,
    sub: string,
    department: string,
    beds: number,
    occupied: number,
    available: number,
  ): OccupancyRow {
    return {
      key,
      name,
      sub,
      department,
      beds,
      occupied,
      available,
      unavailable: Math.max(0, beds - occupied - available),
      percent: beds > 0 ? Math.round((occupied / beds) * 100) : 0,
    };
  }
}
