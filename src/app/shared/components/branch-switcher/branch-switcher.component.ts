import { Component, computed, inject, input, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { Popover, PopoverModule } from 'primeng/popover';
import { SelectModule } from 'primeng/select';
import { finalize } from 'rxjs';
import { AuthApiService } from '../../../core/api/auth-api.service';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { MenuAccessService } from '../../../core/services/menu-access.service';
import { SessionBootstrapService } from '../../../core/services/session-bootstrap.service';

/**
 * Active-branch switcher.
 * - `pill` (top bar, board 2): 36px pill with green dot + branch name → 300px popover listing branches.
 * - `panel`: full-width select (account menu / mobile drawer).
 * - `header`: legacy compact select.
 */
@Component({
  selector: 'app-branch-switcher',
  imports: [FormsModule, SelectModule, PopoverModule],
  host: {
    '[class.branch-switcher--header]': 'appearance() === "header"',
    '[class.branch-switcher--panel]': 'appearance() === "panel"',
    '[class.branch-switcher--pill]': 'appearance() === "pill"',
  },
  template: `
    @if (session.showBranchSwitcher()) {
      @if (appearance() === 'pill') {
        <button
          type="button"
          class="branch-pill"
          aria-haspopup="dialog"
          [attr.aria-expanded]="popoverOpen()"
          [attr.aria-label]="'Active branch: ' + activeName() + '. Switch branch'"
          [disabled]="switching()"
          (click)="popover()?.toggle($event)"
        >
          <span class="branch-pill__dot" aria-hidden="true"></span>
          <span class="branch-pill__name">{{ activeName() }}</span>
          <i class="pi pi-chevron-down branch-pill__chev" aria-hidden="true"></i>
        </button>
        <p-popover
          styleClass="hms-branch-popover"
          appendTo="body"
          (onShow)="popoverOpen.set(true)"
          (onHide)="popoverOpen.set(false)"
        >
          <div class="branch-pop">
            <p class="branch-pop__label">Branches</p>
            <ul class="branch-pop__list" role="listbox" aria-label="Branches">
              @for (b of session.branches(); track b.id) {
                <li>
                  <button
                    type="button"
                    role="option"
                    class="branch-pop__row"
                    [class.branch-pop__row--selected]="b.id === selectedId()"
                    [attr.aria-selected]="b.id === selectedId()"
                    [disabled]="switching()"
                    (click)="pick(b.id)"
                  >
                    <span class="branch-pop__dot" aria-hidden="true"></span>
                    <span class="branch-pop__text">
                      <span class="branch-pop__name">{{ b.name }}</span>
                      <span class="branch-pop__sub">
                        {{ b.code }}@if (b.isMain) { · Main branch }@if (b.currencyCode) { · {{ b.currencyCode }} }
                      </span>
                    </span>
                    @if (b.id === selectedId()) {
                      <i class="pi pi-check branch-pop__check" aria-hidden="true"></i>
                    }
                  </button>
                </li>
              }
            </ul>
            <p class="branch-pop__note">Switching branch reloads menus and data for that branch.</p>
          </div>
        </p-popover>
      } @else {
        <p-select
          [options]="options()"
          optionLabel="label"
          optionValue="value"
          [ngModel]="selectedId()"
          (ngModelChange)="onBranchChange($event)"
          [disabled]="switching()"
          placeholder="Branch"
          ariaLabel="Active branch"
          [styleClass]="selectStyleClass()"
          panelStyleClass="text-sm"
          appendTo="body"
        />
      }
    }
  `,
  styles: `
    :host.branch-switcher--panel {
      display: block;
      width: 100%;
    }
    :host.branch-switcher--panel ::ng-deep .branch-switcher-select {
      width: 100%;
    }
    :host.branch-switcher--pill {
      display: inline-flex;
      min-width: 0;
    }
    .branch-pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      height: 36px;
      max-width: 220px;
      padding: 0 12px 0 12px;
      border: 1px solid #e2e8f0;
      border-radius: 999px;
      background: #fff;
      color: #0f172a;
      font: inherit;
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
      transition:
        background 0.14s ease,
        border-color 0.14s ease;
    }
    .branch-pill:hover:not(:disabled),
    .branch-pill[aria-expanded='true'] {
      background: #f8fafc;
      border-color: #cbd5e1;
    }
    .branch-pill:focus-visible {
      outline: none;
      box-shadow: 0 0 0 3px rgb(16 24 40 / 0.16);
    }
    .branch-pill:disabled {
      opacity: 0.6;
      cursor: progress;
    }
    .branch-pill__dot,
    .branch-pop__dot {
      flex: 0 0 8px;
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #059669;
    }
    .branch-pill__name {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .branch-pill__chev {
      font-size: 0.6rem;
      color: #94a3b8;
    }
    .branch-pop {
      width: 300px;
      max-width: calc(100vw - 32px);
      padding: 8px;
      box-sizing: border-box;
    }
    .branch-pop__label {
      margin: 4px 8px 6px;
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: #94a3b8;
    }
    .branch-pop__list {
      margin: 0;
      padding: 0;
      list-style: none;
      max-height: 320px;
      overflow-y: auto;
    }
    .branch-pop__row {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      padding: 8px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      font: inherit;
      text-align: left;
      cursor: pointer;
    }
    .branch-pop__row:hover:not(:disabled) {
      background: #f8fafc;
    }
    .branch-pop__row--selected,
    .branch-pop__row--selected:hover:not(:disabled) {
      background: #f1f5f9;
    }
    .branch-pop__row:disabled {
      opacity: 0.6;
      cursor: default;
    }
    .branch-pop__text {
      display: flex;
      flex-direction: column;
      min-width: 0;
      flex: 1 1 auto;
    }
    .branch-pop__name {
      font-size: 13px;
      font-weight: 600;
      color: #0f172a;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .branch-pop__sub {
      font-size: 11.5px;
      color: #64748b;
    }
    .branch-pop__check {
      font-size: 0.75rem;
      color: #101828;
    }
    .branch-pop__note {
      margin: 6px 0 0;
      padding: 8px 8px 2px;
      border-top: 1px solid #eef2f6;
      font-size: 11.5px;
      line-height: 1.45;
      color: #64748b;
    }
  `,
})
export class BranchSwitcherComponent {
  readonly appearance = input<'header' | 'panel' | 'pill'>('header');

  readonly session = inject(AuthSessionService);
  private readonly authApi = inject(AuthApiService);
  private readonly menuAccess = inject(MenuAccessService);
  private readonly bootstrap = inject(SessionBootstrapService);
  private readonly router = inject(Router);
  private readonly messages = inject(MessageService);

  readonly popover = viewChild(Popover);

  readonly switching = signal(false);
  readonly popoverOpen = signal(false);

  readonly options = computed(() =>
    this.session.branches().map((b) => ({
      label: b.isMain ? `${b.name}` : b.name,
      value: b.id,
    })),
  );

  readonly selectedId = computed(() => this.session.activeBranchId());

  readonly activeName = computed(() => this.session.activeBranch()?.name ?? 'Select branch');

  readonly selectStyleClass = computed(() =>
    this.appearance() === 'panel'
      ? 'branch-switcher-select branch-switcher-select--panel w-full'
      : 'branch-switcher-select !min-w-[8rem] !max-w-[12rem]',
  );

  pick(branchId: number): void {
    this.popover()?.hide();
    this.onBranchChange(branchId);
  }

  onBranchChange(branchId: number | null): void {
    if (branchId == null || branchId === this.session.activeBranchId()) return;
    this.switching.set(true);
    this.authApi
      .switchBranch({ branchId })
      .pipe(finalize(() => this.switching.set(false)))
      .subscribe({
        next: (res) => {
          this.session.applyBranchSwitch(res);
          this.menuAccess.clear();
          this.bootstrap.reload().subscribe({
            complete: () => {
              void this.router.navigateByUrl(this.router.url);
            },
            error: () => {
              this.messages.add({
                severity: 'warn',
                summary: 'Menus',
                detail: 'Branch switched, but menus could not be refreshed.',
              });
              void this.router.navigateByUrl(this.router.url);
            },
          });
        },
        error: () => {
          this.messages.add({
            severity: 'error',
            summary: 'Branch',
            detail: 'Could not switch branch. Try again.',
          });
        },
      });
  }
}
