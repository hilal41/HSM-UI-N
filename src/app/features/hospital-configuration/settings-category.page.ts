import { formatDate, formatNumber } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { finalize } from 'rxjs';
import { HospitalConfigurationApiService } from '../../core/api/hospital-configuration-api.service';
import type {
  HospitalConfiguration,
  HospitalConfigurationCategory,
  HospitalConfigurationSetting,
} from '../../core/models/api-contracts';
import { MenuPermissionService } from '../../core/services/menu-permission.service';
import { HmsBlockSkeletonComponent } from '../../shared/components/hms-block-skeleton/hms-block-skeleton.component';
import {
  HmsFilterChipsComponent,
  type HmsFilterChip,
} from '../../shared/components/hms-filter-chips/hms-filter-chips.component';
import { HmsStatePanelComponent } from '../../shared/components/hms-state-panel/hms-state-panel.component';
import { SurfacePanelComponent } from '../../shared/components/surface-panel/surface-panel.component';
import { previewMrn } from '../../shared/utils/hospital-profile.utils';
import { HospitalFormatService } from '../../core/services/hospital-format.service';

/**
 * Schema-driven settings page: renders one configuration category entirely from the
 * database-backed schema (labels, control types, choices, defaults, ordering,
 * validation limits) returned by the hospital-configuration API.
 */
@Component({
  selector: 'app-hospital-settings-category-page',
  imports: [
    FormsModule,
    SurfacePanelComponent,
    HmsBlockSkeletonComponent,
    InputTextModule,
    SelectModule,
    CheckboxModule,
    ButtonModule,
    MessageModule,
    TableModule,
    ToggleSwitchModule,
    HmsFilterChipsComponent,
    HmsStatePanelComponent,
  ],
  templateUrl: './settings-category.page.html',
  styleUrl: './settings-category.page.scss',
})
export class SettingsCategoryPage implements OnInit {
  private readonly api = inject(HospitalConfigurationApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly messages = inject(MessageService);
  private readonly menuPerms = inject(MenuPermissionService);
  private readonly formats = inject(HospitalFormatService);

  loading = false;
  saving = false;
  errorMessage: string | null = null;

  categoryCode = '';
  title = '';
  subtitle = '';

  configuration: HospitalConfiguration | null = null;
  category: HospitalConfigurationCategory | null = null;
  /** Draft values keyed by setting key ('true'/'false' strings for booleans). */
  draft: Record<string, string | null> = {};

  /** Feature settings table: search text + module chip filter. */
  featureSearch = '';
  moduleFilter: string = 'all';

  ngOnInit(): void {
    this.route.data.subscribe((data) => {
      this.categoryCode = (data['category'] as string) ?? '';
      this.title = (data['title'] as string) ?? 'Hospital settings';
      this.subtitle = (data['subtitle'] as string) ?? '';
      this.load();
    });
  }

  get canEdit(): boolean {
    const menuCode = this.category?.menuCode;
    return !!menuCode && this.menuPerms.can(menuCode, 'edit');
  }

  get isMrnCategory(): boolean {
    return this.categoryCode.toLowerCase() === 'mrn';
  }

  /** PrimeIcons class for the current category's card header. */
  get categoryIcon(): string {
    switch (this.categoryCode.toLowerCase()) {
      case 'localization':
        return 'pi-globe';
      case 'mrn':
        return 'pi-hashtag';
      case 'features':
        return 'pi-sliders-h';
      default:
        return 'pi-cog';
    }
  }

  get mrnPreview(): string {
    if (!this.configuration) return '';
    return previewMrn(
      this.draft['mrn.format'] ?? '',
      this.configuration.hospitalCode,
      this.draft['mrn.prefix'] ?? '',
      this.configuration.mrnNextNumber,
    );
  }

  /** Category missing from a successful load = no permission for this page. */
  get isForbidden(): boolean {
    return !!this.configuration && !this.category;
  }

  get errorTitle(): string {
    return this.isForbidden ? `You don't have access to ${this.title}` : `Couldn't load ${this.title}`;
  }

  get isFeaturesCategory(): boolean {
    return this.categoryCode.toLowerCase() === 'features';
  }

  get isLocalizationCategory(): boolean {
    return this.categoryCode.toLowerCase() === 'localization';
  }

  /** Form card title per category (design: "Settings" / "Format"). */
  get formTitle(): string {
    if (this.isMrnCategory) return 'Format';
    return 'Settings';
  }

  /** Settings rendered in the editor field grid (Features renders booleans as a table). */
  get formSettings(): HospitalConfigurationSetting[] {
    const all = this.category?.settings ?? [];
    return this.isFeaturesCategory ? all.filter((s) => !this.isBoolean(s)) : all;
  }

  /** Boolean workflow toggles shown in the Features table. */
  get featureSettings(): HospitalConfigurationSetting[] {
    return this.isFeaturesCategory ? (this.category?.settings ?? []).filter((s) => this.isBoolean(s)) : [];
  }

  get moduleChips(): HmsFilterChip<string>[] {
    const rows = this.featureSettings;
    const counts = new Map<string, number>();
    for (const s of rows) {
      const m = this.moduleFor(s).label;
      counts.set(m, (counts.get(m) ?? 0) + 1);
    }
    return [
      { label: 'All', value: 'all', count: rows.length },
      ...[...counts.entries()].map(([label, count]) => ({ label, value: label, count })),
    ];
  }

  get filteredFeatureSettings(): HospitalConfigurationSetting[] {
    const q = this.featureSearch.trim().toLowerCase();
    return this.featureSettings.filter((s) => {
      if (this.moduleFilter !== 'all' && this.moduleFor(s).label !== this.moduleFilter) return false;
      if (!q) return true;
      return (
        s.label.toLowerCase().includes(q) ||
        (s.description ?? '').toLowerCase().includes(q) ||
        s.key.toLowerCase().includes(q)
      );
    });
  }

  get enabledFeatureCount(): number {
    return this.featureSettings.filter((s) => this.boolValue(s.key)).length;
  }

  /**
   * Module a workflow setting belongs to, inferred from its key/label (the schema has no
   * module field). Falls back to "General".
   */
  moduleFor(setting: HospitalConfigurationSetting): { label: string; tone: string } {
    const text = `${setting.key} ${setting.label}`.toLowerCase();
    if (/(billing|payment|invoice|cashier|receipt|fee)/.test(text)) return { label: 'Billing', tone: 'warn' };
    if (/(lab|test|sample|specimen)/.test(text)) return { label: 'Laboratory', tone: 'lab' };
    if (/(pharmacy|medicine|dispens|stock|prescription)/.test(text)) return { label: 'Pharmacy', tone: 'info' };
    if (/(ipd|admission|ward|bed|discharge)/.test(text)) return { label: 'IPD', tone: 'muted' };
    if (/(checkup|doctor|patient|visit|clinical|allerg|vital|registration|token|queue)/.test(text))
      return { label: 'Clinical', tone: 'ok' };
    return { label: 'General', tone: 'muted' };
  }

  /** Wide text inputs (format strings, long text) span two grid columns. */
  isWide(setting: HospitalConfigurationSetting): boolean {
    return setting.dataType === 'Text' && (setting.maxLength ?? 0) > 40;
  }

  optionLabel(setting: HospitalConfigurationSetting): string {
    const v = this.draft[setting.key];
    if (v == null || v === '') return '—';
    if (this.isBoolean(setting)) return this.boolValue(setting.key) ? 'On' : 'Off';
    return setting.options.find((o) => o.value === v)?.label ?? v;
  }

  private findDraft(fragment: string): string | null {
    const setting = this.category?.settings.find((s) => s.key.toLowerCase().includes(fragment));
    return setting ? (this.draft[setting.key] ?? null) : null;
  }

  /** Live preview rows for the Localization aside, formatted with the draft values. */
  get localizationPreview(): { label: string; value: string }[] {
    const rows: { label: string; value: string }[] = [];
    const now = new Date();
    const dateFmt = this.findDraft('dateformat');
    if (dateFmt) rows.push({ label: 'Date', value: this.safeFormat(now, dateFmt) });
    const timeFmt = this.findDraft('timeformat');
    if (timeFmt) rows.push({ label: 'Time', value: this.safeFormat(now, timeFmt) });
    const currency = this.findDraft('currency');
    if (currency != null) {
      rows.push({ label: 'Amount', value: `${currency} ${formatNumber(1234.56, 'en-US', '1.2-2')}`.trim() });
    }
    return rows;
  }

  /** Settings echoed in the aside under the computed preview rows. */
  get asideSettings(): HospitalConfigurationSetting[] {
    return (this.category?.settings ?? []).filter((s) => {
      const k = s.key.toLowerCase();
      if (this.isLocalizationCategory && (k.includes('dateformat') || k.includes('timeformat') || k.includes('currency')))
        return false;
      if (this.isMrnCategory) return true;
      return this.isSelect(s) || this.isBoolean(s);
    });
  }

  private safeFormat(date: Date, fmt: string): string {
    try {
      return formatDate(date, fmt, 'en-US');
    } catch {
      return fmt;
    }
  }

  /** Restores every editable setting to its schema default (not saved until "Save changes"). */
  resetToDefaults(): void {
    if (!this.category) return;
    const draft = { ...this.draft };
    for (const s of this.category.settings) {
      if (s.isEditable) draft[s.key] = s.defaultValue ?? null;
    }
    this.draft = draft;
    this.messages.add({
      severity: 'info',
      summary: 'Defaults restored',
      detail: 'Review the values and click Save changes to apply them.',
    });
  }

  isBoolean(setting: HospitalConfigurationSetting): boolean {
    return setting.dataType === 'Boolean';
  }

  isSelect(setting: HospitalConfigurationSetting): boolean {
    return setting.dataType === 'Select';
  }

  isNumber(setting: HospitalConfigurationSetting): boolean {
    return setting.dataType === 'Number';
  }

  boolValue(key: string): boolean {
    return (this.draft[key] ?? '').toLowerCase() === 'true';
  }

  setBoolValue(key: string, checked: boolean): void {
    this.draft[key] = checked ? 'true' : 'false';
  }

  load(): void {
    this.loading = true;
    this.errorMessage = null;
    this.api
      .getSettings()
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (config) => this.apply(config),
        error: (err: { error?: { message?: string } }) => {
          this.errorMessage =
            err?.error?.message ?? 'Could not load hospital configuration settings.';
        },
      });
  }

  save(): void {
    if (!this.category) return;
    const settings = this.category.settings
      .filter((s) => s.isEditable)
      .map((s) => ({ key: s.key, value: this.draft[s.key] ?? null }));
    if (settings.length === 0) return;

    this.saving = true;
    this.api
      .updateSettings({ settings })
      .pipe(finalize(() => (this.saving = false)))
      .subscribe({
        next: (config) => {
          this.apply(config);
          if (this.isLocalizationCategory) this.applyFormats();
          this.messages.add({
            severity: 'success',
            summary: 'Saved',
            detail: `${this.title} updated.`,
          });
        },
        error: (err: { error?: { message?: string } }) => {
          this.messages.add({
            severity: 'error',
            summary: 'Save failed',
            detail: err?.error?.message ?? 'Could not save settings.',
          });
        },
      });
  }

  /** New currency/date/time formats take effect across the app without signing in again. */
  private applyFormats(): void {
    const value = (fragment: string) => {
      const key = Object.keys(this.draft).find((k) => k.toLowerCase().endsWith(fragment));
      return key ? this.draft[key] : null;
    };
    this.formats.apply({
      currencySymbol: value('currencysymbol') ?? undefined,
      dateFormat: value('dateformat') ?? undefined,
      timeFormat: value('timeformat') ?? undefined,
    });
  }

    private apply(config: HospitalConfiguration): void {
    this.configuration = config;
    this.category =
      config.categories.find(
        (c) => c.code.toLowerCase() === this.categoryCode.toLowerCase(),
      ) ?? null;
    if (!this.category) {
      this.errorMessage = 'You do not have access to these settings.';
      return;
    }

    const draft: Record<string, string | null> = {};
    for (const setting of this.category.settings) {
      draft[setting.key] = setting.value ?? setting.defaultValue ?? null;
    }
    this.draft = draft;
  }
}
