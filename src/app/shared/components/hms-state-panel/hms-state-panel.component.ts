import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ButtonModule } from 'primeng/button';

export type HmsStateKind = 'error' | 'forbidden' | 'not-found';

/**
 * Error / 403 / 404 state card (board 2, M2).
 * - `error`: red "!" tile — e.g. "Couldn't load the worklist" + Report issue / Retry + mono `ref`.
 * - `forbidden`: amber lock tile — "You don't have access to Admin › Users" + Request access / Go to dashboard.
 * - `not-found`: big grey "404" + message + "← Back to …".
 * Project extra content (e.g. a search field) into the default slot; it renders above the buttons.
 */
@Component({
  selector: 'app-hms-state-panel',
  standalone: true,
  imports: [ButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="hms-state" [attr.data-kind]="kind()" [attr.role]="kind() === 'error' ? 'alert' : null">
      @if (kind() === 'not-found') {
        <div class="hms-state__404" aria-hidden="true">404</div>
      } @else {
        <div class="hms-state__tile" aria-hidden="true">
          @if (kind() === 'forbidden') {
            <i class="pi pi-lock"></i>
          } @else {
            <span>!</span>
          }
        </div>
      }
      <h2 class="hms-state__title">{{ resolvedTitle() }}</h2>
      @if (message()) {
        <p class="hms-state__message">{{ message() }}</p>
      }
      <div class="hms-state__extra"><ng-content /></div>
      @if (secondaryLabel() || primaryLabel()) {
        <div class="hms-state__actions">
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
              (click)="primaryAction.emit()"
            ></button>
          }
        </div>
      }
      @if (ref()) {
        <p class="hms-state__ref">Ref: {{ ref() }}</p>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    .hms-state {
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 40px 24px;
      text-align: center;
      background: var(--hms-color-surface, #fff);
      border: var(--hms-card-border, 1px solid #eef2f6);
      border-radius: var(--hms-radius-card, 12px);
      box-shadow: var(--hms-shadow-card, 0 1px 2px rgb(15 23 42 / 0.05));
    }
    .hms-state__tile {
      display: grid;
      place-items: center;
      width: 52px;
      height: 52px;
      margin-bottom: 14px;
      border-radius: 14px;
      font-size: 22px;
      font-weight: 800;
      background: #fef2f2;
      color: #b91c1c;
    }
    .hms-state[data-kind='forbidden'] .hms-state__tile {
      background: #fffbeb;
      color: #b45309;
    }
    .hms-state__tile .pi {
      font-size: 1.25rem;
    }
    .hms-state__404 {
      margin-bottom: 6px;
      font-size: 64px;
      font-weight: 800;
      line-height: 1;
      letter-spacing: -0.04em;
      color: #cbd5e1;
    }
    .hms-state__title {
      margin: 0;
      font-size: 16px;
      font-weight: 700;
      line-height: 1.35;
      color: #0f172a;
    }
    .hms-state__message {
      margin: 6px 0 0;
      max-width: 440px;
      font-size: 13px;
      line-height: 1.5;
      color: #64748b;
    }
    .hms-state__extra:empty {
      display: none;
    }
    .hms-state__extra {
      margin-top: 16px;
      width: 100%;
      max-width: 360px;
    }
    .hms-state__actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 8px;
      margin-top: 18px;
    }
    .hms-state__actions .p-button {
      min-height: 34px !important;
    }
    .hms-state__ref {
      margin: 14px 0 0;
      font-family: var(--hms-font-mono, ui-monospace, Menlo, monospace);
      font-size: 11.5px;
      color: #94a3b8;
    }
  `,
})
export class HmsStatePanelComponent {
  readonly kind = input<HmsStateKind>('error');
  readonly title = input('');
  readonly message = input('');
  /** Request / correlation id shown in mono under the buttons. */
  readonly ref = input('');
  readonly primaryLabel = input('');
  readonly primaryIcon = input('');
  readonly secondaryLabel = input('');
  readonly secondaryIcon = input('');

  readonly primaryAction = output<void>();
  readonly secondaryAction = output<void>();

  readonly resolvedTitle = computed(() => {
    const t = this.title();
    if (t) return t;
    switch (this.kind()) {
      case 'forbidden':
        return "You don't have access to this page";
      case 'not-found':
        return 'Page not found';
      default:
        return "Couldn't load this page";
    }
  });
}
