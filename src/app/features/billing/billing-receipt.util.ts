import type { BillingInvoice } from '../../core/models/api-contracts';

/**
 * 80mm thermal receipt (design M7): monospace, centred header, item lines, TOTAL, payments,
 * Paid / Balance, optional Cash tendered / Change, short footer. Opens a print window.
 */
export interface ReceiptPrintOptions {
  branchName?: string | null;
  cashierName?: string | null;
  currency?: string;
  /** Invoice date/time already formatted in the hospital's format on the branch clock. */
  dateText?: string | null;
  /** Cash handed over by the patient for the latest payment (shows Cash / Change lines). */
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

export function buildReceiptHtml(inv: BillingInvoice, opts: ReceiptPrintOptions = {}): string {
  const cur = esc(opts.currency ?? 'Rs');
  const when = new Date(inv.invoiceDate);
  const dateText =
    opts.dateText ?? `${when.toLocaleDateString()} ${when.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  const lines = inv.lines
    .map((l) => {
      const qty = l.qty !== 1 ? `<div class="sub">${esc(l.qty)} × ${money(l.unitPrice)}${l.discount ? ` − ${money(l.discount)}` : ''}</div>` : '';
      return `${row(esc(l.description), money(l.lineTotal))}${qty}`;
    })
    .join('');
  const pays = inv.payments
    .map((p) => row(`${esc(p.method)} · ${esc(p.paymentNo)}`, money(p.amount)))
    .join('');
  const cash =
    opts.tendered != null && opts.tendered > 0
      ? row('Cash tendered', money(opts.tendered)) + row('Change', money(opts.change ?? 0))
      : '';
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(inv.invoiceNo)}</title>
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
  <div class="c h">${esc(opts.branchName || 'Health ERP')}</div>
  <div class="c muted">Payment receipt</div>
  <hr>
  ${row('Invoice', esc(inv.invoiceNo))}
  ${row('Date', esc(dateText))}
  ${row('Patient', esc(inv.patientName))}
  ${inv.patientVisitId ? row('Visit', '#' + esc(inv.patientVisitId)) : ''}
  ${opts.cashierName ? row('Cashier', esc(opts.cashierName)) : ''}
  <hr>
  ${lines || '<div class="c muted">No items</div>'}
  <hr>
  ${row('Subtotal', money(inv.subTotal))}
  ${inv.discountAmount ? row('Discount', '-' + money(inv.discountAmount)) : ''}
  ${inv.taxAmount ? row('Tax', money(inv.taxAmount)) : ''}
  ${row('TOTAL ' + cur, money(inv.total), 'total')}
  <hr>
  ${pays || '<div class="c muted">No payments</div>'}
  ${cash}
  <hr>
  ${row('Paid', money(inv.paidAmount), 'b')}
  ${row('Balance', money(inv.balanceAmount), 'b')}
  ${inv.status === 'Void' ? '<div class="c b">*** VOID ***</div>' : ''}
  <hr>
  <div class="c muted">Thank you. Please keep this receipt.</div>
  <div class="c muted">Refunds only with the original receipt.</div>
  <script>window.onload = function () { window.print(); };</script>
</body></html>`;
}

/** Opens a small window with the 80mm receipt and triggers print. Returns false when pop-ups are blocked. */
export function printInvoiceReceipt(inv: BillingInvoice, opts: ReceiptPrintOptions = {}): boolean {
  const w = window.open('', '_blank', 'width=380,height=640');
  if (!w) return false;
  w.document.write(buildReceiptHtml(inv, opts));
  w.document.close();
  return true;
}
