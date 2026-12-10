# Shared building blocks (phase 1 — already implemented)

Global CSS: `src/styles.css` section "BOARD 2 DESIGN SYSTEM". Shell: `src/app/shared/layout/main-shell/*`.

## Components (`src/app/shared/components/`)
- `app-hms-stat-cards` — `stats: {label, value, note?, tone?: 'ok'|'warn'|'bad'|'neutral'}[]`, `columns=4`, `loading`. Put between header and table.
- `app-hms-filter-chips` — `chips: {label, value, count?, disabled?}[]`, `[(value)]` (or `[value]` + `(valueChange)`), `ariaLabel`.
- `app-hms-state-panel` — `kind: 'error'|'forbidden'|'not-found'`, `title`, `message`, `ref`, `primaryLabel/Icon`, `secondaryLabel/Icon`; outputs `(primaryAction)`, `(secondaryAction)`; projected content renders above buttons.
- `app-hms-crud-empty-state` — old API unchanged (`icon`, `title`, `description`, `actionable`, `actionLabel`, `(action)`), plus `primaryLabel/primaryIcon`, `secondaryLabel/secondaryIcon`. Primary emits both `(primaryAction)` and `(action)` — bind only one. Secondary emits `(secondaryAction)`.

## Page patterns
- Header: `<app-surface-panel title subtitle>` renders the white header card. Actions in `surfacePanelActions`: `hms-toolbar-solid` = navy primary; `hms-toolbar-chip` = secondary. Also `hms-btn-primary`, `hms-btn-secondary`, `hms-btn-warn`, `hms-btn-danger`, `hms-btn-row` (28px outline row CTA). Icon-only `p-button-text` buttons automatically get 28×28 row-action style.
- Table card: `<div class="hms-table-card">` → `<div class="hms-table-toolbar">` containing `<span class="hms-search"><i class="pi pi-search"></i><input pInputText class="hms-toolbar-search"></span>`, `<app-hms-filter-chips>`, `<span class="hms-toolbar-count">`; then the `p-table`. A p-table caption also gets toolbar style. A bare `.hms-crud-table` is a card on its own.
- Cells: `.hms-cell-primary` + `.hms-cell-sub`, `.hms-cell-mono`, `.hms-cell-num` (th and td), `.hms-cell-actions`; selected row `hms-row-selected`.
- Status pills: `p-tag` severities auto-map (success→ok, warn, danger→bad, info, secondary/contrast→muted). Non-PrimeNG: `.hms-pill.hms-pill--ok|warn|bad|info|muted|lab`.
- Dialogs: add `hms-dialog-s|-m|-l` (440/640/860) to `styleClass`, remove inline width. Subtitle: `#header` template with `.p-dialog-title` + `.hms-dialog-subtitle`. Body `.hms-dialog-body > .hms-dialog-scroll`. Footer: Cancel (`p-button-text` renders as secondary pill) then primary; optional `.hms-dialog-footer-note` on the left. Tabs `.hms-dialog-tabs > .hms-dialog-tab(--active)`; amber callout `.hms-callout-warn`. Bottom sheets < 768px automatically.
- Delete confirm: the shell's confirm renders red when `acceptButtonStyleClass` contains "danger" or header/message/acceptLabel matches delete|remove|void|deactivate|discard. Give a real `header` ("Delete doctor?") and `acceptLabel` ("Delete doctor"). Do NOT add page-level `<p-confirmDialog />` (the shell has one).
- Side panel layout: `.hms-list-with-panel` (1fr 360px) or `--wide` (1fr 400px), with `.hms-panel-card`, `.hms-panel-card__title`, `.hms-panel-card__note`.
- Editor layout: `.hms-editor-layout` → `.hms-form-card` + `.hms-form-card-title` + `.hms-field-grid-3` / `-2` (spans `.hms-span-2`, `.hms-span-full`); `.hms-aside-card` with `.hms-kv-row` and `pButton.hms-aside-cta`.
- Fields: `.hms-field`, `.hms-field-label(--required)`, `.hms-field-error`, `.hms-input-money`, `.hms-input-code`, `hms-invalid`.
- Loading: `.hms-skeleton(--strong|--pill|--block)`; `app-hms-table-loading-body` already renders skeleton rows.

## Shell notes
- Search pill goes to Patients (Ctrl/⌘K). No notifications bell (no data source).
- `app-branch-switcher appearance="pill"`, `app-account-menu appearance="avatar"|"drawer"`.
