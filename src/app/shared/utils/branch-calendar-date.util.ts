const DEFAULT_BRANCH_TIME_ZONE = 'Asia/Karachi';

/** Calendar YYYY-MM-DD in the given IANA time zone (en-CA locale). */
export function toBranchYmd(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timeZone || DEFAULT_BRANCH_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/**
 * Branch-calendar YYYY-MM-DD for today (or today ± offsetDays). Use this instead of
 * `new Date().toISOString().slice(0, 10)`, which is the UTC date — at UTC+5 it is still
 * "yesterday" until 05:00 local.
 */
export function branchTodayYmd(timeZone: string, offsetDays = 0): string {
  return toBranchYmd(new Date(Date.now() + offsetDays * 86_400_000), timeZone);
}

/** Date at local noon for the branch's calendar today (stable for datepickers). */
export function branchCalendarToday(timeZone: string): Date {
  const ymd = toBranchYmd(new Date(), timeZone || DEFAULT_BRANCH_TIME_ZONE);
  return ymdToLocalDate(ymd);
}

/** Parse YYYY-MM-DD as a local Date at noon (avoids DST edge cases in pickers). */
export function ymdToLocalDate(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

export function resolveBranchTimeZone(timeZoneId: string | null | undefined): string {
  return timeZoneId?.trim() || DEFAULT_BRANCH_TIME_ZONE;
}

/**
 * Parse a datetime returned by the API. The API stores UTC but serialises without a zone
 * designator (e.g. `2026-09-19T22:34:25.199`), which `new Date()` would read as browser-local.
 * Pin it to UTC so the instant is correct before formatting in the branch's time zone.
 */
export function parseApiInstant(iso: string): Date {
  if (!iso) return new Date(NaN);
  const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/.test(iso);
  return new Date(hasZone ? iso : `${iso}Z`);
}
