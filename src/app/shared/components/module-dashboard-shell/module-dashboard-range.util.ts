export interface ModuleDashboardDateRange {
  fromDate: string;
  toDate: string;
}

export interface ModuleSalesTrendDay {
  date: string;
  saleCount: number;
  total: number;
}

function toYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseYmd(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Last 7 calendar days including today (matches home dashboard default). */
export function defaultModuleDashboardRange(): ModuleDashboardDateRange {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const from = new Date(today);
  from.setDate(from.getDate() - 6);
  return { fromDate: toYmd(from), toDate: toYmd(today) };
}

export function formatTrendDayLabel(ymd: string): string {
  const date = parseYmd(ymd);
  return date.toLocaleDateString(undefined, { weekday: 'short' });
}

/**
 * Fill every calendar day in [fromYmd, toYmd] so charts show continuous axes
 * even when the API only returns days that had sales.
 */
export function fillSalesTrendDays(
  fromDate: string,
  toDate: string,
  sparse: ReadonlyArray<{ date: string; saleCount: number; total: number }>,
): ModuleSalesTrendDay[] {
  if (!fromDate || !toDate) {
    return sparse.map((r) => ({
      date: r.date.slice(0, 10),
      saleCount: r.saleCount,
      total: r.total,
    }));
  }

  const byDate = new Map<string, { saleCount: number; total: number }>();
  for (const row of sparse) {
    const key = row.date.slice(0, 10);
    byDate.set(key, { saleCount: row.saleCount, total: row.total });
  }

  const from = parseYmd(fromDate.slice(0, 10));
  const to = parseYmd(toDate.slice(0, 10));
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    return [...byDate.entries()]
      .map(([date, v]) => ({ date, ...v }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  const start = from <= to ? from : to;
  const end = from <= to ? to : from;
  const filled: ModuleSalesTrendDay[] = [];
  const cursor = new Date(start);

  while (cursor <= end) {
    const key = toYmd(cursor);
    const hit = byDate.get(key);
    filled.push({
      date: key,
      saleCount: hit?.saleCount ?? 0,
      total: hit?.total ?? 0,
    });
    cursor.setDate(cursor.getDate() + 1);
  }

  return filled;
}
