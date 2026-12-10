import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * Shimmer skeleton rows for PrimeNG `p-table` (board 2, M1 — no spinners). Use inside:
 * `<ng-template pTemplate="loadingbody" let-columns><app-hms-table-loading-body [cols]="columns?.length || N" /></ng-template>`
 * and set `[showLoader]="false"` on the table to hide the default spinner mask.
 */
@Component({
  selector: 'app-hms-table-loading-body',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (r of rowIndices(); track r) {
      <tr class="hms-table-skel-tr" aria-hidden="true">
        @for (c of colIndices(); track c) {
          <td class="hms-table-skel-td">
            <span
              class="hms-skeleton"
              [class.hms-skeleton--strong]="c === 0"
              [style.width]="widthFor(r, c)"
            ></span>
            @if (c === 0 && r % 2 === 0) {
              <span class="hms-skeleton hms-table-skel-sub" [style.width]="'38%'"></span>
            }
          </td>
        }
      </tr>
    }
  `,
  styles: `
    :host {
      display: contents;
    }
    .hms-table-skel-td {
      padding: var(--hms-table-cell-py) var(--hms-table-cell-px);
      vertical-align: middle;
    }
    .hms-table-skel-sub {
      height: 7px;
      margin-top: 6px;
    }
  `,
})
export class HmsTableLoadingBodyComponent {
  readonly rows = input(10);
  readonly cols = input(6);

  readonly rowIndices = computed(() =>
    Array.from({ length: this.rows() }, (_, i) => i),
  );
  readonly colIndices = computed(() =>
    Array.from({ length: Math.max(1, this.cols()) }, (_, i) => i),
  );

  widthFor(r: number, c: number): string {
    const widths = ['62%', '78%', '50%', '70%', '44%', '68%', '55%', '72%', '58%'];
    return widths[(c + r) % widths.length];
  }
}
