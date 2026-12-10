import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-module-dashboard-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './module-dashboard-shell.component.html',
  styleUrl: './module-dashboard-shell.component.scss',
})
export class ModuleDashboardShellComponent {
  readonly title = input.required<string>();
  readonly subtitle = input('Today at a glance');
  readonly icon = input('pi pi-chart-bar');
}
