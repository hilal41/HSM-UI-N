import { inject, Pipe, PipeTransform } from '@angular/core';
import { HospitalFormatService, type HmsDateMode } from '../../core/services/hospital-format.service';

/**
 * `{{ row.createdAt | hmsDate: 'datetime' }}` — hospital date/time format on the branch's clock.
 * Use instead of Angular's `date` pipe for any value that comes from the API.
 */
@Pipe({ name: 'hmsDate', pure: false })
export class HmsDatePipe implements PipeTransform {
  private readonly formats = inject(HospitalFormatService);
  private lastValue: unknown = undefined;
  private lastMode: HmsDateMode | undefined;
  private lastVersion = '';
  private lastResult: string | null = null;

  transform(value: string | Date | null | undefined, mode: HmsDateMode = 'date'): string | null {
    // Impure so it reacts to the hospital's settings arriving; memoised so change detection stays cheap.
    const version = this.formats.version();
    if (value === this.lastValue && mode === this.lastMode && version === this.lastVersion) {
      return this.lastResult;
    }
    this.lastValue = value;
    this.lastMode = mode;
    this.lastVersion = version;
    this.lastResult = this.formats.formatDate(value, mode);
    return this.lastResult;
  }
}
