import type { PhrmySale } from '../../core/models/api-contracts';

/**
 * 80mm thermal receipt (same design as the billing invoice receipt, see billing-receipt.util.ts):
 * monospace, centred header, item lines, TOTAL, paid in full. Opens a print window.
 */
export interface PharmacyReceiptPrintOptions {
  /** Shop / hospital name — the headline of the receipt. */
  hospitalName?: string | null;
  branchName?: string | null;
  /** Shop address, printed under the name. */
  address?: string | null;
  /** Shop phone, so the customer can call about a return. */
  phone?: string | null;
  /** DRAP / pharmacy licence number — inspectors look for it on the receipt. */
  licenseNumber?: string | null;
  /** NTN / STRN, when the shop is registered for sales tax. */
  taxNumber?: string | null;
  cashierName?: string | null;
  currency?: string;
  /** Sale date/time already formatted in the hospital's format on the branch clock. */
  dateText?: string | null;
  /** Cash handed over by the customer (shows Cash / Change lines). */
  tendered?: number | null;
  change?: number | null;
}

function esc(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function money(n: number): string {
  return (Number(n) || 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function row(left: string, right: string, cls = ''): string {
  return `<div class="r ${cls}"><span>${left}</span><span>${right}</span></div>`;
}

/** Wallet names read better on a receipt than the stored code. */
function methodLabel(method: string): string {
  switch (method) {
    case 'BankTransfer':
      return 'Bank transfer';
    case 'Cash':
      return 'Cash';
    default:
      return esc(method);
  }
}

export function buildPharmacySaleReceiptHtml(sale: PhrmySale, opts: PharmacyReceiptPrintOptions = {}): string {
  const cur = esc(opts.currency ?? 'Rs');
  const when = new Date(sale.saleDate);
  const dateText =
    opts.dateText ?? `${when.toLocaleDateString()} ${when.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  const lines = sale.lines
    .map((l) => {
      const qty = l.qty !== 1 ? `<div class="sub">${esc(l.qty)} × ${money(l.unitPrice)}</div>` : '';
      return `${row(esc(l.medicineName), money(l.lineTotal))}${qty}`;
    })
    .join('');
  const cash =
    opts.tendered != null && opts.tendered > 0
      ? row('Cash tendered', money(opts.tendered)) + row('Change', money(opts.change ?? 0))
      : '';

  // How it was paid. A walk-in cash sale prints one line; a split or wallet payment prints the
  // reference the customer will quote if anything goes wrong.
  const payments = (sale.payments ?? [])
    .filter((p) => p.amount > 0)
    .map((p) => row(methodLabel(p.method) + (p.referenceNo ? ` · ${esc(p.referenceNo)}` : ''), money(p.amount)))
    .join('');
  const balance =
    sale.balanceAmount > 0
      ? row('Balance (khata)', money(sale.balanceAmount), 'b') +
        '<div class="c muted">Please settle your khata on your next visit.</div>'
      : '';
  const headerLines = [
    opts.address ? `<div class="c muted">${esc(opts.address)}</div>` : '',
    opts.phone ? `<div class="c muted">Ph: ${esc(opts.phone)}</div>` : '',
    opts.licenseNumber ? `<div class="c muted">Licence: ${esc(opts.licenseNumber)}</div>` : '',
    opts.taxNumber ? `<div class="c muted">NTN: ${esc(opts.taxNumber)}</div>` : '',
  ].join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(sale.saleNo)}</title>
<style>
  @page { size: 80mm auto; margin: 4mm; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 8px; width: 72mm; font: 12px/1.45 ui-monospace, Menlo, Consolas, monospace; color: #000; }
  .c { text-align: center; }
  .h { font-size: 14px; font-weight: 700; }
  .muted { color: #333; }
  hr { border: 0; border-top: 1px dashed #000; margin: 6px 0; }
  .r { display: flex; justify-content: space-between; gap: 8px; }
  .r span:first-child { min-width: 0; overflow-wrap: anywhere; }
  .r span:last-child { white-space: nowrap; }
  .sub { padding-left: 8px; font-size: 11px; color: #333; }
  .total { font-size: 14px; font-weight: 700; margin: 2px 0; }
  .b { font-weight: 700; }
</style></head><body>
  <div class="c h">${esc(opts.hospitalName || opts.branchName || 'Health ERP')}</div>
  ${opts.hospitalName && opts.branchName ? `<div class="c muted">${esc(opts.branchName)}</div>` : ''}
  ${headerLines}
  <hr>
  ${row('Sale', esc(sale.saleNo))}
  ${row('Date', esc(dateText))}
  ${row('Type', sale.saleType?.toLowerCase() === 'rx' ? 'Prescription' : 'Walk-in')}
  ${sale.patientName ? row('Patient', esc(sale.patientName)) : ''}
  ${sale.customerName ? row('Customer', esc(sale.customerName)) : ''}
  ${sale.customerPhone ? row('Phone', esc(sale.customerPhone)) : ''}
  ${opts.cashierName ? row('Cashier', esc(opts.cashierName)) : ''}
  <hr>
  ${lines || '<div class="c muted">No items</div>'}
  <hr>
  ${row('Subtotal', money(sale.subTotal))}
  ${sale.discount ? row('Discount', '-' + money(sale.discount)) : ''}
  ${sale.tax ? row('Tax', money(sale.tax)) : ''}
  ${row('TOTAL ' + cur, money(sale.total), 'total')}
  ${payments}
  ${cash}
  <hr>
  ${row('Paid', money(sale.paidAmount ?? sale.total), 'b')}
  ${balance}
  ${sale.notes ? `<hr>${row('Note', esc(sale.notes))}` : ''}
  <hr>
  <div class="c muted">Thank you. Please keep this receipt.</div>
  <script>window.onload = function () { window.print(); };</script>
</body></html>`;
}

/** Opens a small window with the 80mm receipt and triggers print. Returns false when pop-ups are blocked. */
export function printPharmacySaleReceipt(sale: PhrmySale, opts: PharmacyReceiptPrintOptions = {}): boolean {
  const w = window.open('', '_blank', 'width=380,height=640');
  if (!w) return false;
  w.document.write(buildPharmacySaleReceiptHtml(sale, opts));
  w.document.close();
  return true;
}
