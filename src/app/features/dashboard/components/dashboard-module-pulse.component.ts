import { ChangeDetectorRef, Component, inject, input, OnInit } from '@angular/core';
import { forkJoin, Observable, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { BillingApiService } from '../../../core/api/billing-api.service';
import { HrApiService } from '../../../core/api/hr-api.service';
import { IpdApiService } from '../../../core/api/ipd-api.service';
import { LabWorklistApiService } from '../../../core/api/lab-worklist-api.service';
import { PharmacyApiService } from '../../../core/api/pharmacy-api.service';
import { MenuPermissionService } from '../../../core/services/menu-permission.service';
import { DashboardStatCardComponent } from './dashboard-stat-card.component';
import type { DashboardStatCard } from '../dashboard-data.service';

@Component({
  selector: 'app-dashboard-module-pulse',
  imports: [DashboardStatCardComponent],
  templateUrl: './dashboard-module-pulse.component.html',
  styleUrl: './dashboard-module-pulse.component.scss',
})
export class DashboardModulePulseComponent implements OnInit {
  private readonly menuPerms = inject(MenuPermissionService);
  private readonly ipdApi = inject(IpdApiService);
  private readonly hrApi = inject(HrApiService);
  private readonly pharmacyApi = inject(PharmacyApiService);
  private readonly labApi = inject(LabWorklistApiService);
  private readonly billingApi = inject(BillingApiService);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly heading = input('Module pulse');

  loading = true;
  cards: DashboardStatCard[] = [];

  ngOnInit(): void {
    const jobs: Record<string, Observable<unknown>> = {};

    if (this.menuPerms.can('ipd.dashboard', 'view')) {
      jobs['ipd'] = this.ipdApi.getDashboard().pipe(catchError(() => of(null)));
    }
    if (this.menuPerms.can('hr.dashboard', 'view')) {
      jobs['hr'] = this.hrApi.getDashboard().pipe(catchError(() => of(null)));
    }
    if (this.menuPerms.can('pharmacy.dashboard', 'view')) {
      jobs['pharmacy'] = this.pharmacyApi.getDashboard().pipe(catchError(() => of(null)));
    }
    if (this.menuPerms.can('laboratory.reports', 'view')) {
      jobs['lab'] = this.labApi.getPendingSummary().pipe(catchError(() => of(null)));
    }
    if (this.menuPerms.can('billing.reports', 'view')) {
      jobs['billing'] = this.billingApi.getDayEnd().pipe(catchError(() => of(null)));
    }

    const keys = Object.keys(jobs);
    if (keys.length === 0) {
      this.loading = false;
      return;
    }

    forkJoin(jobs).subscribe({
      next: (res) => {
        this.cards = this.buildCards(res);
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.loading = false;
        this.cdr.markForCheck();
      },
    });
  }

  private buildCards(res: Record<string, unknown>): DashboardStatCard[] {
    const cards: DashboardStatCard[] = [];
    const ipd = res['ipd'] as { activeInpatients: number; occupancyPercent: number } | null;
    if (ipd) {
      cards.push({
        key: 'pulse-ipd',
        label: 'IPD active',
        value: ipd.activeInpatients,
        icon: 'pi pi-home',
        hint: `${ipd.occupancyPercent}% bed occupancy`,
        route: '/app/ipd',
        tone: 'blue',
      });
    }
    const hr = res['hr'] as { pendingExpenses: number; staffCount: number } | null;
    if (hr) {
      cards.push({
        key: 'pulse-hr',
        label: 'HR pending',
        value: hr.pendingExpenses,
        icon: 'pi pi-id-card',
        hint: `${hr.staffCount} staff profiles`,
        route: '/app/hr',
        tone: 'amber',
      });
    }
    const ph = res['pharmacy'] as { todaySalesTotal: number; pendingRxCount: number } | null;
    if (ph) {
      cards.push({
        key: 'pulse-pharmacy',
        label: 'Pharmacy today',
        value: ph.todaySalesTotal,
        icon: 'pi pi-shopping-bag',
        hint: `${ph.pendingRxCount} pending Rx`,
        route: '/app/pharmacy',
        valueFormat: 'money',
        tone: 'green',
      });
    }
    const lab = res['lab'] as { totalPending: number } | null;
    if (lab) {
      cards.push({
        key: 'pulse-lab',
        label: 'Lab pending',
        value: lab.totalPending,
        icon: 'pi pi-wave-pulse',
        hint: 'Orders awaiting processing',
        route: '/app/laboratory/reports',
        tone: 'blue',
      });
    }
    const billing = res['billing'] as { outstandingBalance: number } | null;
    if (billing) {
      cards.push({
        key: 'pulse-billing',
        label: 'Outstanding',
        value: billing.outstandingBalance,
        icon: 'pi pi-wallet',
        hint: 'Today day-end summary',
        route: '/app/billing/reports',
        valueFormat: 'money',
        tone: 'amber',
      });
    }
    return cards;
  }
}
