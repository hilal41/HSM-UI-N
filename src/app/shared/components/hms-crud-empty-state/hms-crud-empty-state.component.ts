import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ButtonModule } from 'primeng/button';

/**
 * Centered empty state (board 2, K1–K3) — use inside p-table `#emptymessage` (td with
 * `hms-table-empty-cell hms-table-empty-cell--crud`) or any card.
 *
 * - 56px icon tile, title 15/700, note 13px muted (max 420px).
 * - Optional buttons below: `secondaryLabel` → (secondaryAction), `primaryLabel` → (primaryAction) and (action).
 *   Bind either (action) or (primaryAction) for the primary button, not both.
 * - Legacy: when `actionable` is true the icon tile itself is clickable and emits (action);
 *   `actionLabel` is shown as a hint line only when no `primaryLabel` is given.
 */
@Component({
  selector: 'app-hms-crud-empty-state',
  standalone: true,
  imports: [ButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="hms-crud-empty">
      @if (actionable()) {
        <button
          type="button"
          class="hms-crud-empty__icon hms-crud-empty__icon--action"
          [attr.aria-label]="actionLabel() || primaryLabel() || title()"
          (click)="action.emit()"
        >
          <i [class]="icon()" aria-hidden="true"></i>
        </button>
      } @else {
        <span class="hms-crud-empty__icon" aria-hidden="true">
          <i [class]="icon()"></i>
        </span>
      }

      <p class="hms-crud-empty__title">{{ title() }}</p>

      @if (description()) {
        <p class="hms-crud-empty__desc">{{ description() }}</p>
      }

      @if (hasButtons()) {
        <div class="hms-crud-empty__actions">
          @if (secondaryLabel()) {
            <button
              pButton
              type="button"
              class="hms-btn-secondary"
              [label]="secondaryLabel()"
              [icon]="secondaryIcon()"
              (click)="secondaryAction.emit()"
            ></button>
          }
          @if (primaryLabel()) {
            <button
              pButton
              type="button"
              class="hms-btn-primary"
              [label]="primaryLabel()"
              [icon]="primaryIcon()"
              (click)="onPrimary()"
            ></button>
          }
        </div>
      } @else if (actionable() && actionLabel()) {
        <p class="hms-crud-empty__hint" aria-hidden="true">{{ actionLabel() }}</p>
      }
    </div>
  `,
})
export class HmsCrudEmptyStateComponent {
  readonly icon = input('pi pi-inbox');
  readonly title = input('Nothing here yet');
  readonly description = input('');
  readonly actionable = input(false);
  readonly actionLabel = input('');

  /** Primary (navy) button label, e.g. "+ Add supplier" / "New patient". */
  readonly primaryLabel = input('');
  readonly primaryIcon = input('');
  /** Secondary (outlined) button label, e.g. "Import Excel" / "Clear filters". */
  readonly secondaryLabel = input('');
  readonly secondaryIcon = input('');

  /** Icon tile click (when `actionable`) and primary button click. */
  readonly action = output<void>();
  readonly primaryAction = output<void>();
  readonly secondaryAction = output<void>();

  readonly hasButtons = computed(() => !!this.primaryLabel() || !!this.secondaryLabel());

  onPrimary(): void {
    this.primaryAction.emit();
    this.action.emit();
  }
}
