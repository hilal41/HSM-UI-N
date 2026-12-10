import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Stacked shimmer line skeletons for forms, dialogs, and non-table loading states (board 2, M1). */
@Component({
  selector: 'app-hms-block-skeleton',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="hms-block-skel" role="status" aria-live="polite" aria-busy="true" [attr.aria-label]="ariaLabel()">
      @for (i of lineIndices(); track i) {
        <span
          class="hms-skeleton"
          [class.hms-skeleton--strong]="i % 4 === 0"
          [style.height]="lineHeight(i)"
          [style.width]="lineWidth(i)"
        ></span>
      }
    </div>
  `,
  styles: `
    .hms-block-skel {
      display: flex;
      flex-direction: column;
      gap: 10px;
      width: 100%;
      min-height: 0;
      flex: 1 1 auto;
      padding: 2px 0;
    }
  `,
})
export class HmsBlockSkeletonComponent {
  readonly lines = input(10);
  readonly ariaLabel = input('Loading');

  readonly lineIndices = computed(() =>
    Array.from({ length: this.lines() }, (_, i) => i),
  );

  lineHeight(i: number): string {
    return i % 4 === 0 ? '14px' : '10px';
  }

  lineWidth(i: number): string {
    const widths = ['40%', '92%', '88%', '95%', '70%', '100%', '55%', '100%', '78%'];
    return widths[i % widths.length];
  }
}
