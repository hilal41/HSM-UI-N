import { inject, Pipe, PipeTransform } from '@angular/core';
import { HospitalFormatService } from '../../core/services/hospital-format.service';

/** `{{ invoice.total | hmsMoney }}` — amount with the hospital's currency symbol (Settings → Localization). */
@Pipe({ name: 'hmsMoney', pure: false })
export class HmsMoneyPipe implements PipeTransform {
  private readonly formats = inject(HospitalFormatService);
  private lastValue: unknown = undefined;
  private lastDigits = -1;
  private lastVersion = '';
  private lastResult: string | null = null;

  transform(value: number | string | null | undefined, digits = 2): string | null {
    const version = this.formats.version();
    if (value === this.lastValue && digits === this.lastDigits && version === this.lastVersion) {
      return this.lastResult;
    }
    this.lastValue = value;
    this.lastDigits = digits;
    this.lastVersion = version;
    this.lastResult = this.formats.formatMoney(value, digits);
    return this.lastResult;
  }
}
