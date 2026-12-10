/**
 * Client-side CSV download for report/list pages that have no server-side export endpoint.
 * Values are written as-is (already-loaded API data); the file opens in Excel.
 */
export type CsvCell = string | number | boolean | null | undefined;

function csvEscape(value: CsvCell): string {
  if (value === null || value === undefined) return '';
  const s = String(value);
  return /[",\r\n]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function buildCsv(headers: string[], rows: CsvCell[][]): string {
  const lines = [headers, ...rows].map((r) => r.map(csvEscape).join(','));
  return lines.join('\r\n');
}

/** Triggers a browser download of `rows` as `<baseName>-YYYY-MM-DD.csv` (UTF-8 with BOM for Excel). */
export function downloadCsv(baseName: string, headers: string[], rows: CsvCell[][]): void {
  const csv = '﻿' + buildCsv(headers, rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const d = new Date();
  const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const a = document.createElement('a');
  a.href = url;
  a.download = `${baseName}-${stamp}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
