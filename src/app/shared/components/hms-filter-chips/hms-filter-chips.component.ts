import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

export interface HmsFilterChip<T = unknown> {
  label: string;
  value: T;
  /** Optional count shown after the label ("Active 22"). */
  count?: number | string | null;
  disabled?: boolean;
}

/**
 * Filter chip row for table toolbars (board 2): 30px pills, 12.5/600. Active chip = navy/white,
 * inactive = white / #334155 / #e2e8f0 border. Single-select.
 *
 * Usage: `<app-hms-filter-chips [chips]="statusChips" [(value)]="statusFilter" />`
 * or `[value]="statusFilter" (valueChange)="onStatus($event)"`.
 */
@Component({
  selector: 'app-hms-filter-chips',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="hms-chips" role="group" [attr.aria-label]="ariaLabel()">
      @for (chip of chips(); track $index) {
        <button
          type="button"
          class="hms-chip"
          [class.hms-chip--active]="isActive(chip)"
          [attr.aria-pressed]="isActive(chip)"
          [disabled]="chip.disabled"
          (click)="select(chip)"
        >
          <span>{{ chip.label }}</span>
          @if (chip.count !== undefined && chip.count !== null && chip.count !== '') {
            <span class="hms-chip__count">{{ chip.count }}</span>
          }
        </button>
      }
    </div>
  `,
  styles: `
    :host {
      display: inline-flex;
      min-width: 0;
      max-width: 100%;
    }
    .hms-chips {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }
    .hms-chip {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      height: 30px;
      padding: 0 12px;
      border: 1px solid #e2e8f0;
      border-radius: 999px;
      background: #ffffff;
      color: #334155;
      font: inherit;
      font-size: 12.5px;
      font-weight: 600;
      line-height: 1;
      white-space: nowrap;
      cursor: pointer;
      transition:
        background 0.14s ease,
        border-color 0.14s ease,
        color 0.14s ease;
    }
    .hms-chip:hover:not(:disabled):not(.hms-chip--active) {
      border-color: #cbd5e1;
      background: #f8fafc;
    }
    .hms-chip:focus-visible {
      outline: none;
      box-shadow: 0 0 0 3px rgb(16 24 40 / 0.16);
    }
    .hms-chip:disabled {
      opacity: 0.55;
      cursor: default;
    }
    .hms-chip--active {
      border-color: var(--hms-color-primary, #101828);
      background: var(--hms-color-primary, #101828);
      color: #ffffff;
    }
    .hms-chip__count {
      font-weight: 600;
      color: #94a3b8;
    }
    .hms-chip--active .hms-chip__count {
      color: rgb(255 255 255 / 0.72);
    }
  `,
})
export class HmsFilterChipsComponent<T = unknown> {
  readonly chips = input<HmsFilterChip<T>[]>([]);
  /** Selected chip value (two-way: `[(value)]`, or `[value]` + `(valueChange)`). */
  readonly value = model<T>(undefined as T);
  readonly ariaLabel = input('Filters');

  isActive(chip: HmsFilterChip<T>): boolean {
    return chip.value === this.value();
  }

  select(chip: HmsFilterChip<T>): void {
    if (chip.disabled || this.isActive(chip)) return;
    this.value.set(chip.value);
  }
}
