import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type HmsStatTone = 'ok' | 'warn' | 'bad' | 'neutral';

export interface HmsStatCard {
  label: string;
  value: string | number;
  /** Small coloured note under the value ("▲ 9% vs prior week"). */
  note?: string | null;
  /** Note colour: ok #059669 · warn #b45309 · bad #b91c1c · neutral #475569 (default). */
  tone?: HmsStatTone;
}

/**
 * KPI row (board 2): 4-column grid of white cards, gap 8px. Label 12.5/600 muted, value 24/700,
 * note 12.5/600 coloured by tone. 2 columns < 960px, 1 column < 480px.
 * Set `[loading]="true"` to render shimmer placeholders.
 */
@Component({
  selector: 'app-hms-stat-cards',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="hms-stats" [style.--hms-stats-cols]="columns()">
      @if (loading()) {
        @for (i of placeholder; track i) {
          <div class="hms-stat" aria-hidden="true">
            <span class="hms-skeleton" style="width: 45%"></span>
            <span class="hms-skeleton hms-skeleton--strong hms-stat__skel-value"></span>
            <span class="hms-skeleton" style="width: 60%"></span>
          </div>
        }
      } @else {
        @for (s of stats(); track $index) {
          <div class="hms-stat">
            <div class="hms-stat__label">{{ s.label }}</div>
            <div class="hms-stat__value">{{ s.value }}</div>
            @if (s.note) {
              <div class="hms-stat__note" [attr.data-tone]="s.tone || 'neutral'">{{ s.note }}</div>
            }
          </div>
        }
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    .hms-stats {
      display: grid;
      grid-template-columns: repeat(var(--hms-stats-cols, 4), minmax(0, 1fr));
      gap: 8px;
    }
    .hms-stat {
      box-sizing: border-box;
      min-width: 0;
      padding: 12px 14px;
      background: var(--hms-color-surface, #fff);
      border: var(--hms-card-border, 1px solid #eef2f6);
      border-radius: var(--hms-radius-card, 12px);
      box-shadow: var(--hms-shadow-card, 0 1px 2px rgb(15 23 42 / 0.05));
    }
    .hms-stat__label {
      font-size: 12.5px;
      font-weight: 600;
      line-height: 1.35;
      color: #64748b;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .hms-stat__value {
      margin: 6px 0 2px;
      font-size: 24px;
      font-weight: 700;
      line-height: 1.15;
      letter-spacing: -0.03em;
      color: #0f172a;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .hms-stat__note {
      font-size: 12.5px;
      font-weight: 600;
      line-height: 1.35;
      color: #475569;
    }
    .hms-stat__note[data-tone='ok'] {
      color: #059669;
    }
    .hms-stat__note[data-tone='warn'] {
      color: #b45309;
    }
    .hms-stat__note[data-tone='bad'] {
      color: #b91c1c;
    }
    .hms-stat .hms-skeleton + .hms-skeleton {
      margin-top: 8px;
    }
    .hms-stat__skel-value {
      width: 55%;
      height: 22px;
    }
    @media (max-width: 959.98px) {
      .hms-stats {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
    @media (max-width: 479.98px) {
      .hms-stats {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class HmsStatCardsComponent {
  readonly stats = input<HmsStatCard[]>([]);
  /** Desktop column count (default 4). */
  readonly columns = input(4);
  readonly loading = input(false);

  protected readonly placeholder = [0, 1, 2, 3];
}
