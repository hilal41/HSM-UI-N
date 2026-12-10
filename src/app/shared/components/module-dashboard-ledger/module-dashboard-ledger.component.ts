import {
  ChangeDetectionStrategy,
  Component,
  effect,
  input,
  signal,
} from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { SkeletonModule } from 'primeng/skeleton';
import {
  EMPTY_LEDGER_METRICS,
  type ModuleDashboardLedgerMetrics,
} from './module-dashboard.util';

@Component({
  selector: 'app-module-dashboard-ledger',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe, SkeletonModule],
  templateUrl: './module-dashboard-ledger.component.html',
  styleUrl: './module-dashboard-ledger.component.scss',
})
export class ModuleDashboardLedgerComponent {
  readonly loading = input(false);
  readonly error = input<string | null>(null);
  readonly metrics = input<ModuleDashboardLedgerMetrics>(EMPTY_LEDGER_METRICS);
  readonly animate = input(true);
  readonly ariaLabel = input('Financial summary');
  /** First pipeline column label — e.g. "Service charges" (hospital) or "Product price" (pharmacy). */
  readonly serviceLabel = input('Service charges');

  readonly display = signal<ModuleDashboardLedgerMetrics>(EMPTY_LEDGER_METRICS);

  private frameId: number | null = null;

  constructor() {
    effect(() => {
      if (this.loading()) {
        this.display.set(EMPTY_LEDGER_METRICS);
        return;
      }
      const target = this.metrics();
      if (this.animate()) {
        this.animateTo(target);
      } else {
        this.display.set(target);
      }
    });
  }

  private animateTo(target: ModuleDashboardLedgerMetrics): void {
    if (this.frameId != null) cancelAnimationFrame(this.frameId);

    const from = this.display();
    const start = performance.now();
    const duration = 680;

    const step = (now: number) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      this.display.set({
        service: Math.round(from.service + (target.service - from.service) * eased),
        discount: Math.round(from.discount + (target.discount - from.discount) * eased),
        net: Math.round(from.net + (target.net - from.net) * eased),
        received: Math.round(from.received + (target.received - from.received) * eased),
        outstanding: Math.round(
          from.outstanding + (target.outstanding - from.outstanding) * eased,
        ),
      });
      if (progress < 1) {
        this.frameId = requestAnimationFrame(step);
      }
    };

    this.frameId = requestAnimationFrame(step);
  }
}
