import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { toPascalTitle } from '../../utils/title-case.util';

/**
 * Page header card + body (board 2 design system).
 *
 * Header (`hms-surface-panel-inner`): white 12px-radius card, padding 12px 16px; back button, title
 * (18/700) + subtitle (12px muted) on the left, `[surfacePanelTitleExtras]` + `[surfacePanelActions]` on
 * the right (gap 6px). `[surfacePanelHeaderFields]` renders under the subtitle. The body (default slot)
 * sits 8px below the header.
 *
 * `title` is always shown in PascalCase words (e.g. "Stock Purchases").
 */
@Component({
  selector: 'app-surface-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule],
  template: `
    <section
      class="hms-surface-panel flex min-h-0 min-w-0 flex-1 flex-col bg-transparent"
      [attr.aria-labelledby]="displayTitle() ? 'hms-surface-panel-title' : null"
    >
      @if (displayTitle() || headerBar()) {
        <div class="hms-surface-panel-inner shrink-0 min-w-0 w-full">
          <div
            class="hms-surface-panel-header-row"
            [class.hms-surface-panel-header-row--bar]="!displayTitle() && headerBar()"
          >
            @if (displayTitle()) {
              <div class="hms-surface-panel-heading">
                <button
                  pButton
                  type="button"
                  class="hms-surface-panel-back p-button-text"
                  aria-label="Go back"
                  title="Back"
                  (click)="goBack()"
                >
                  <i class="pi pi-arrow-left hms-surface-panel-back__icon" aria-hidden="true"></i>
                </button>
                <div class="min-w-0 flex-1">
                  <h1 id="hms-surface-panel-title" class="truncate">
                    {{ displayTitle() }}
                  </h1>
                  @if (subtitle()) {
                    <p class="truncate">{{ subtitle() }}</p>
                  }
                  <div class="hms-surface-panel-header-fields min-w-0">
                    <ng-content select="[surfacePanelHeaderFields]" />
                  </div>
                </div>
              </div>
            }
            <div class="hms-surface-panel-actions-row">
              <ng-content select="[surfacePanelTitleExtras]" />
              <ng-content select="[surfacePanelActions]" />
            </div>
          </div>
        </div>
      }
      <div
        class="hms-surface-panel-body flex min-h-0 min-w-0 flex-1 flex-col"
        [class.hms-surface-panel-body--after-header]="!!displayTitle() || headerBar()"
      >
        <ng-content />
      </div>
    </section>
  `,
  styles: [
    `
      .hms-surface-panel-header-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px 16px;
        min-width: 0;
      }

      .hms-surface-panel-header-row--bar {
        justify-content: space-between;
      }

      .hms-surface-panel-header-row--bar .hms-surface-panel-actions-row {
        flex: 1 1 auto;
        justify-content: space-between;
      }

      .hms-surface-panel-heading {
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;
        flex: 1 1 16rem;
      }

      .hms-surface-panel-header-fields:empty {
        display: none;
      }

      .hms-surface-panel-header-fields {
        margin-top: 8px;
      }

      .hms-surface-panel-actions-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: flex-end;
        gap: 6px;
        min-width: 0;
        flex: 0 1 auto;
      }

      .hms-surface-panel-back {
        flex: 0 0 auto;
        width: 32px !important;
        height: 32px !important;
        min-width: 32px !important;
        min-height: 32px !important;
        margin: 0;
        padding: 0 !important;
        border-radius: 8px !important;
        border: 1px solid var(--hms-color-border) !important;
        background: var(--hms-color-surface) !important;
        color: var(--hms-color-text-muted) !important;
        box-shadow: none !important;
        transition:
          border-color 0.14s ease,
          background 0.14s ease,
          color 0.14s ease;
      }

      .hms-surface-panel-back:hover {
        border-color: var(--hms-color-border-input) !important;
        background: var(--hms-color-row-divider) !important;
        color: var(--hms-color-text) !important;
      }

      .hms-surface-panel-back:focus-visible {
        outline: none;
        box-shadow: var(--hms-focus-ring) !important;
        border-color: var(--hms-color-primary) !important;
      }

      .hms-surface-panel-back__icon {
        display: block;
        font-size: 0.8rem !important;
        line-height: 1;
      }

      @media (max-width: 960px) {
        .hms-surface-panel-actions-row {
          width: 100%;
          flex: 1 1 100%;
          justify-content: flex-start;
        }
      }
    `,
  ],
})
export class SurfacePanelComponent {
  private readonly location = inject(Location);

  readonly title = input<string>();
  readonly subtitle = input<string>();
  /** When true, render the top toolbar row even if `title` is empty (extras + actions only). */
  readonly headerBar = input(false);

  /** Shared page titles always render in PascalCase words. */
  readonly displayTitle = computed(() => {
    const raw = this.title();
    const formatted = toPascalTitle(raw);
    return formatted || undefined;
  });

  goBack(): void {
    this.location.back();
  }
}
