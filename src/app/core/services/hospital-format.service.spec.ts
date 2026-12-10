import { TestBed } from '@angular/core/testing';
import { AuthSessionService } from './auth-session.service';
import { HospitalFormatService } from './hospital-format.service';

describe('HospitalFormatService', () => {
  let formats: HospitalFormatService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: AuthSessionService, useValue: { branchTimeZone: () => 'Asia/Karachi' } }],
    });
    formats = TestBed.inject(HospitalFormatService);
  });

  it('shows a zone-less API instant on the branch clock (UTC+5)', () => {
    // QA case: stored 2026-09-19T22:34Z, which is 03:34 on 20 Sep in Karachi.
    expect(formats.formatDate('2026-09-19T22:34:25.199', 'datetime')).toBe('20/09/2026 03:34');
  });

  it('treats an explicit Z the same as a zone-less instant', () => {
    expect(formats.formatDate('2026-09-19T22:34:25Z', 'datetime')).toBe('20/09/2026 03:34');
  });

  it('does not shift calendar-only values such as date of birth', () => {
    expect(formats.formatDate('1990-05-01')).toBe('01/05/1990');
    expect(formats.formatDate('1990-05-01T00:00:00')).toBe('01/05/1990');
  });

  it('follows the hospital date and 12-hour time settings', () => {
    formats.apply({ dateFormat: 'yyyy-MM-dd', timeFormat: 'hh:mm a', currencySymbol: '$' });
    expect(formats.formatDate('2026-09-20T09:05:00Z', 'datetime')).toBe('2026-09-20 02:05 PM');
    expect(formats.formatDate('2026-09-19T19:00:00Z', 'time')).toBe('12:00 AM');
  });

  it('formats money with the hospital symbol', () => {
    expect(formats.formatMoney(1800)).toBe('Rs 1,800.00');
    expect(formats.formatMoney(-12.5)).toBe('-Rs 12.50');
    formats.apply({ currencySymbol: '$' });
    expect(formats.formatMoney(1800)).toBe('$1,800.00');
  });

  it('returns null for empty values and falls back to defaults on reset', () => {
    expect(formats.formatDate(null)).toBeNull();
    expect(formats.formatMoney(undefined)).toBeNull();
    formats.apply({ currencySymbol: 'AED' });
    formats.reset();
    expect(formats.currencySymbol()).toBe('Rs');
  });
});
