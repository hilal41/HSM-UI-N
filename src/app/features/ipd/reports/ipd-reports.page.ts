import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { IpdApiService } from '../../../core/api/ipd-api.service';
import type { IpdReportSummary } from '../../../core/models/api-contracts';
import { HmsStatCardsComponent, type HmsStatCard } from '../../../shared/components/hms-stat-cards/hms-stat-cards.component';
import { HmsStatePanelComponent } from '../../../shared/components/hms-state-panel/hms-state-panel.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { branchTodayYmd } from '../../../shared/utils/branch-calendar-date.util';

@Component({
  selector: 'app-ipd-reports-page',
  imports: [FormsModule, SurfacePanelComponent, ButtonModule, HmsStatCardsComponent, HmsStatePanelComponent],
  templateUrl: './ipd-reports.page.html',
})
export class IpdReportsPage implements OnInit {
  private readonly api = inject(IpdApiService);
  private readonly session = inject(AuthSessionService);
  private readonly messages = inject(MessageService);
  private readonly cdr = inject(ChangeDetectorRef);

  from = branchTodayYmd(this.session.branchTimeZone(), -7);
  to = branchTodayYmd(this.session.branchTimeZone());
  summary: IpdReportSummary | null = null;
  loading = false;
  errorMessage: string | null = null;

  get periodStats(): HmsStatCard[] {
    const s = this.summary;
    if (!s) return [];
    const net = s.admissionsInPeriod - s.dischargesInPeriod;
    return [
      { label: 'Admissions', value: s.admissionsInPeriod, note: 'Period total', tone: 'neutral' },
      { label: 'Discharges', value: s.dischargesInPeriod, note: 'Period total', tone: 'neutral' },
      {
        label: 'Net change',
        value: net > 0 ? `+${net}` : net,
        note: 'Admissions minus discharges',
        tone: 'neutral',
      },
      {
        label: 'Occupancy now',
        value: `${s.occupancyPercent}%`,
        note: `${s.bedsTotal - s.bedsAvailable} of ${s.bedsTotal} beds occupied`,
        tone: s.occupancyPercent >= 85 ? 'warn' : 'neutral',
      },
    ];
  }

  get nowStats(): HmsStatCard[] {
    const s = this.summary;
    if (!s) return [];
    return [
      { label: 'Active inpatients', value: s.activeInpatients, note: 'Currently admitted', tone: 'neutral' },
      {
        label: 'Beds available',
        value: s.bedsAvailable,
        note: `${s.bedsTotal} beds total`,
        tone: s.bedsAvailable === 0 ? 'bad' : 'ok',
      },
      { label: 'Beds total', value: s.bedsTotal, note: 'Configured in wards', tone: 'neutral' },
    ];
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.errorMessage = null;
    this.api.getReportSummary(this.from, this.to).subscribe({
      next: (res) => {
        this.summary = res;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.loading = false;
        this.errorMessage = 'The IPD summary could not be loaded for this period.';
        this.messages.add({ severity: 'error', summary: 'IPD Reports', detail: 'Could not load summary.' });
        this.cdr.markForCheck();
      },
    });
  }
}
