import { computed, inject, Injectable, signal } from '@angular/core';
import type { HospitalLocalization } from '../models/api-contracts';
import { parseApiInstant } from '../../shared/utils/branch-calendar-date.util';
import { AuthSessionService } from './auth-session.service';

/** `date` = calendar date, `datetime` = date + time, `time` = time only. */
export type HmsDateMode = 'date' | 'datetime' | 'time' | 'timeSeconds';

/** Mirrors `HospitalProfileDefaults` in the API. */
const DEFAULT_LOCALIZATION: HospitalLocalization = {
  currencySymbol: 'Rs',
  dateFormat: 'dd/MM/yyyy',
  timeFormat: 'HH:mm',
};

interface WallClock {
  y: string;
  mo: string;
  d: string;
  h: number;
  mi: string;
  s: string;
}

/** `yyyy-MM-dd`, or a zone-less midnight the API uses for date-only values (DOB, hire date…). */
const CALENDAR_ONLY = /^(\d{4})-(\d{2})-(\d{2})(?:T00:00(?::00(?:\.0+)?)?)?$/;

/**
 * Hospital display formats (Settings → Localization & formats) plus the active branch's time zone.
 *
 * The API stores UTC and serialises instants without a zone designator, so formatting them with
 * Angular's `DatePipe` shows UTC as if it were browser-local, in US format, with a hard-coded
 * currency. Everything user-visible should go through `hmsDate` / `hmsMoney` (or these methods)
 * so the hospital's choices and the branch's calendar apply everywhere.
 */
@Injectable({ providedIn: 'root' })
export class HospitalFormatService {
  private readonly session = inject(AuthSessionService);
  private readonly settings = signal<HospitalLocalization>(DEFAULT_LOCALIZATION);
  private readonly partsFormatters = new Map<string, Intl.DateTimeFormat>();
  private readonly numberFormatters = new Map<number, Intl.NumberFormat>();

  readonly currencySymbol = computed(() => this.settings().currencySymbol);
  readonly dateFormat = computed(() => this.settings().dateFormat);
  readonly timeFormat = computed(() => this.settings().timeFormat);

  /** Changes whenever formatted output would change; the impure pipes memoise on it. */
  readonly version = computed(() => {
    const s = this.settings();
    return `${s.currencySymbol}|${s.dateFormat}|${s.timeFormat}|${this.session.branchTimeZone()}`;
  });

  apply(localization: Partial<HospitalLocalization> | null | undefined): void {
    this.settings.set({
      currencySymbol: localization?.currencySymbol?.trim() || DEFAULT_LOCALIZATION.currencySymbol,
      dateFormat: localization?.dateFormat?.trim() || DEFAULT_LOCALIZATION.dateFormat,
      timeFormat: localization?.timeFormat?.trim() || DEFAULT_LOCALIZATION.timeFormat,
    });
  }

  reset(): void {
    this.settings.set(DEFAULT_LOCALIZATION);
  }

  /**
   * Formats an API date/instant. Zone-less timestamps are treated as UTC instants and shown on the
   * branch's clock; plain calendar dates (`yyyy-MM-dd`, or midnight with no zone) are shown as-is.
   */
  formatDate(value: string | Date | null | undefined, mode: HmsDateMode = 'date'): string | null {
    if (value == null || value === '') return null;
    const clock = this.toWallClock(value);
    if (!clock) return typeof value === 'string' ? value : null;

    const date = this.dateFormat()
      .replace('yyyy', clock.y)
      .replace('MM', clock.mo)
      .replace('dd', clock.d);
    const time = this.formatTime(clock, mode === 'timeSeconds');
    switch (mode) {
      case 'date':
        return date;
      case 'time':
      case 'timeSeconds':
        return time;
      default:
        return `${date} ${time}`;
    }
  }

  /** `Rs 1,800.00` — the hospital's currency symbol with fixed decimals. */
  formatMoney(value: number | string | null | undefined, digits = 2): string | null {
    if (value == null || value === '') return null;
    const n = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(n)) return null;
    const symbol = this.currencySymbol();
    const amount = this.numberFormatter(digits).format(Math.abs(n));
    // Single-glyph symbols ($, €, £) sit flush; code-like symbols (Rs, AED) get a space.
    const body = symbol.length > 1 ? `${symbol} ${amount}` : `${symbol}${amount}`;
    return n < 0 ? `-${body}` : body;
  }

  private formatTime(c: WallClock, seconds: boolean): string {
    const sec = seconds ? `:${c.s}` : '';
    if (this.timeFormat().startsWith('hh')) {
      const h12 = c.h % 12 === 0 ? 12 : c.h % 12;
      return `${String(h12).padStart(2, '0')}:${c.mi}${sec} ${c.h < 12 ? 'AM' : 'PM'}`;
    }
    return `${String(c.h).padStart(2, '0')}:${c.mi}${sec}`;
  }

  private toWallClock(value: string | Date): WallClock | null {
    if (typeof value === 'string') {
      const m = CALENDAR_ONLY.exec(value.trim());
      if (m) return { y: m[1], mo: m[2], d: m[3], h: 0, mi: '00', s: '00' };
    }
    const instant = typeof value === 'string' ? parseApiInstant(value.trim()) : value;
    if (Number.isNaN(instant.getTime())) return null;

    const parts: Record<string, string> = {};
    for (const p of this.partsFormatter(this.session.branchTimeZone()).formatToParts(instant)) {
      parts[p.type] = p.value;
    }
    return {
      y: parts['year'],
      mo: parts['month'],
      d: parts['day'],
      h: Number(parts['hour']) % 24,
      mi: parts['minute'],
      s: parts['second'],
    };
  }

  private partsFormatter(timeZone: string): Intl.DateTimeFormat {
    let f = this.partsFormatters.get(timeZone);
    if (!f) {
      f = new Intl.DateTimeFormat('en-GB', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
      });
      this.partsFormatters.set(timeZone, f);
    }
    return f;
  }

  private numberFormatter(digits: number): Intl.NumberFormat {
    let f = this.numberFormatters.get(digits);
    if (!f) {
      f = new Intl.NumberFormat('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
      this.numberFormatters.set(digits, f);
    }
    return f;
  }
}
