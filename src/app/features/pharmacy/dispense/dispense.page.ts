import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectorRef, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { Subject, debounceTime, distinctUntilChanged, finalize, of, switchMap } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { PharmacyApiService } from '../../../core/api/pharmacy-api.service';
import {
  PHRMY_PAYMENT_METHODS,
  type PhrmyCustomer,
  type PhrmyPaymentMethod,
  type PhrmyPosItem,
  type PhrmyRxQueueItem,
  type PhrmySale,
  type PhrmySalePaymentRequest,
} from '../../../core/models/api-contracts';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import {
  HmsFilterChipsComponent,
  type HmsFilterChip,
} from '../../../shared/components/hms-filter-chips/hms-filter-chips.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';
import { HmsMoneyPipe } from '../../../shared/pipes/hms-money.pipe';
import { HospitalFormatService } from '../../../core/services/hospital-format.service';
import { ReceiptLetterheadService } from '../../../core/services/receipt-letterhead.service';
import { printPharmacySaleReceipt } from '../pharmacy-receipt.util';

interface DraftLine {
  medicineId: number;
  medicineName: string;
  qty: number;
  unitPrice: number;
  /** Base units in one sale pack (a strip), for the per-pack stepper. */
  salePackSize?: number | null;
  saleUnitLabel?: string | null;
  patientMedicineId?: number | null;
}

/** One method's share of the money being taken for this sale. */
interface PaymentDraft {
  method: PhrmyPaymentMethod;
  amount: number;
  tendered: number | null;
  referenceNo: string;
}

/** Notes the cashier is most likely to be handed. */
const CASH_PRESETS = [100, 500, 1000, 5000];

@Component({
  selector: 'app-pharmacy-dispense-page',
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    HmsMoneyPipe,
    SurfacePanelComponent,
    HmsCrudEmptyStateComponent,
    HmsFilterChipsComponent,
    ButtonModule,
    DialogModule,
    InputTextModule,
    InputNumberModule,
  ],
  templateUrl: './dispense.page.html',
  styleUrl: './dispense.page.scss',
})
export class PharmacyDispensePage implements OnInit {
  private readonly api = inject(PharmacyApiService);
  protected readonly formats = inject(HospitalFormatService);
  private readonly letterheads = inject(ReceiptLetterheadService);
  private readonly route = inject(ActivatedRoute);
  private readonly messages = inject(MessageService);
  private readonly cdr = inject(ChangeDetectorRef);

  /** Placeholder rows while the first catalogue page is on its way. */
  readonly skeletonRows = [1, 2, 3, 4, 5, 6];

  saleType: 'Rx' | 'Otc' = 'Otc';
  checkupId: number | null = null;
  visitId: number | null = null;
  patientId: number | null = null;
  patientLabel = '';

  // ── Catalog: searched, ranked and paged on the server, so a 5,000-item shop keeps up ──
  catalogLoading = false;
  readonly search = signal('');
  readonly category = signal('');
  readonly rows = signal<PhrmyPosItem[]>([]);
  readonly totalCount = signal(0);
  private readonly searchTerm$ = new Subject<string>();

  lines: DraftLine[] = [];
  discount = 0;
  tax = 0;
  notes = '';
  saving = false;
  lastSale: PhrmySale | null = null;
  printAfterSale = true;

  // ── Who is buying ────────────────────────────────────────────────────────────
  walkInName = '';
  walkInPhone = '';
  customer: PhrmyCustomer | null = null;
  customerSearch = '';
  customerResults: PhrmyCustomer[] = [];
  customerSearching = false;

  // ── Take payment dialog ──────────────────────────────────────────────────────
  paymentOpen = false;
  payments: PaymentDraft[] = [];
  onCredit = false;
  readonly methods = PHRMY_PAYMENT_METHODS;
  readonly cashPresets = CASH_PRESETS;

  readonly catalogCount = computed(() => this.totalCount());
  readonly filteredRows = computed(() => this.rows());

  /** Categories in the loaded page — a quick filter, not the whole taxonomy. */
  readonly categoryChips = computed<HmsFilterChip<string>[]>(() => {
    const counts = new Map<string, number>();
    for (const r of this.rows()) {
      const c = (r.category ?? '').trim();
      if (c) counts.set(c, (counts.get(c) ?? 0) + 1);
    }
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const active = this.category();
    if (active && !top.some(([c]) => c === active)) top.push([active, counts.get(active) ?? 0]);
    return [
      { label: 'All', value: '', count: this.totalCount() },
      ...top.map(([c, n]) => ({ label: c, value: c, count: n })),
    ];
  });

  ngOnInit(): void {
    this.letterheads.ensureLoaded();

    const q = this.route.snapshot.queryParamMap;
    const checkupId = Number(q.get('checkupId'));
    const visitId = Number(q.get('visitId'));
    const patientId = Number(q.get('patientId'));
    if (checkupId > 0) {
      this.saleType = 'Rx';
      this.checkupId = checkupId;
      this.visitId = visitId > 0 ? visitId : null;
      this.patientId = patientId > 0 ? patientId : null;
      this.loadRx(checkupId);
    }

    // One request per keystroke burst, and a later result always wins.
    this.searchTerm$
      .pipe(
        debounceTime(250),
        distinctUntilChanged(),
        switchMap((term) => {
          this.catalogLoading = true;
          return this.api
            .getPosItems({
              search: term || undefined,
              category: this.category() || undefined,
              page: 1,
              pageSize: 100,
            })
            .pipe(
              catchError(() => of({ items: [] as PhrmyPosItem[], totalCount: 0, page: 1, pageSize: 100 })),
              finalize(() => (this.catalogLoading = false)),
            );
        }),
      )
      .subscribe((res) => {
        this.rows.set(res.items);
        this.totalCount.set(res.totalCount);
        this.repriceLinesFromCatalog();
        this.cdr.markForCheck();
      });

    this.loadCatalog();
  }

  loadCatalog(): void {
    this.searchTerm$.next(this.search());
  }

  onSearchChange(value: string): void {
    this.search.set(value ?? '');
    this.searchTerm$.next(this.search());
  }

  onCategoryChange(value: unknown): void {
    this.category.set(typeof value === 'string' ? value : '');
    this.loadCatalog();
  }

  clearFilters(): void {
    this.search.set('');
    this.category.set('');
    this.loadCatalog();
  }

  /**
   * Enter in the search box (barcode scanners send Enter): ask the server for the exact barcode or
   * shop-code hit, fall back to the only row on screen, then clear the box for the next scan.
   */
  onSearchEnter(): void {
    const term = this.search().trim();
    if (!term) return;
    this.api
      .lookupPosItem(term)
      .pipe(catchError(() => of(null)))
      .subscribe((item) => {
        const pick = item ?? (this.rows().length === 1 ? this.rows()[0] : null);
        if (!pick) return;
        this.addProduct(pick);
        if (pick.qtyOnHand > 0) this.onSearchChange('');
        this.cdr.markForCheck();
      });
  }

  /** Green it can be sold, amber it is running out, grey there is none. */
  stockTone(item: PhrmyPosItem): 'ok' | 'low' | 'out' {
    if (item.qtyOnHand <= 0) return 'out';
    return item.isLowStock ? 'low' : 'ok';
  }

  /** Within three months — worth the cashier's eye before it is sold. */
  isExpirySoon(expiry?: string | null): boolean {
    if (!expiry) return false;
    const days = (new Date(expiry.slice(0, 10) + 'T00:00:00').getTime() - Date.now()) / 86400000;
    return days < 90;
  }

  methodLabel(method: PhrmyPaymentMethod): string {
    return method === 'BankTransfer' ? 'Bank' : method;
  }

  methodIcon(method: PhrmyPaymentMethod): string {
    switch (method) {
      case 'Cash':
        return 'pi pi-money-bill';
      case 'Card':
        return 'pi pi-credit-card';
      case 'Easypaisa':
      case 'JazzCash':
        return 'pi pi-mobile';
      case 'BankTransfer':
        return 'pi pi-building';
      default:
        return 'pi pi-ellipsis-h';
    }
  }

  initialsFor(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  private repriceLinesFromCatalog(): void {
    if (this.lines.length === 0) return;
    const priceById = new Map(this.rows().map((c) => [c.medicineId, c.salePrice]));
    this.lines = this.lines.map((l) =>
      l.unitPrice > 0 ? l : { ...l, unitPrice: priceById.get(l.medicineId) ?? l.unitPrice },
    );
  }

  loadRx(checkupId: number): void {
    this.api.getRxQueue({ page: 1, pageSize: 50 }).subscribe({
      next: (res) => {
        const item = res.items.find((x) => x.checkupId === checkupId);
        if (item) this.applyRx(item);
      },
    });
  }

  applyRx(item: PhrmyRxQueueItem): void {
    this.patientLabel = `${item.patientName}${item.mrn ? ' · ' + item.mrn : ''}`;
    this.checkupId = item.checkupId;
    this.visitId = item.patientVisitId;
    this.patientId = item.patientId;
    this.saleType = 'Rx';
    const byId = new Map(this.rows().map((c) => [c.medicineId, c]));
    this.lines = item.lines
      .filter((l) => l.remainingQty > 0 || (l.quantity == null && l.dispenseStatus !== 'Dispensed'))
      .map((l) => ({
        medicineId: l.medicineId,
        medicineName: l.medicineName,
        qty: l.remainingQty > 0 ? l.remainingQty : 1,
        unitPrice: byId.get(l.medicineId)?.salePrice ?? 0,
        salePackSize: byId.get(l.medicineId)?.salePackSize ?? null,
        saleUnitLabel: byId.get(l.medicineId)?.saleUnitLabel ?? null,
        patientMedicineId: l.patientMedicineId,
      }));
    this.cdr.markForCheck();
  }

  addProduct(item: PhrmyPosItem, qty = 1): void {
    if (qty <= 0 || item.qtyOnHand <= 0) {
      if (item.qtyOnHand <= 0) {
        this.messages.add({
          severity: 'warn',
          summary: 'Out of stock',
          detail: `${item.medicineName} has no quantity on hand.`,
        });
      }
      return;
    }
    const existing = this.lines.find((l) => l.medicineId === item.medicineId && !l.patientMedicineId);
    if (existing) {
      existing.qty += qty;
    } else {
      this.lines.push({
        medicineId: item.medicineId,
        medicineName: item.medicineName,
        qty,
        unitPrice: item.salePrice,
        salePackSize: item.salePackSize,
        saleUnitLabel: item.saleUnitLabel,
      });
    }
    this.saleType = this.checkupId ? 'Rx' : 'Otc';
    this.cdr.markForCheck();
  }

  /** Adds one whole sale pack (a strip) rather than a single loose unit. */
  addPack(item: PhrmyPosItem, event?: Event): void {
    event?.stopPropagation();
    this.addProduct(item, this.packSizeOf(item.salePackSize));
  }

  packSizeOf(salePackSize?: number | null): number {
    return salePackSize && salePackSize > 0 ? salePackSize : 1;
  }

  bumpQty(index: number, delta: number): void {
    const line = this.lines[index];
    if (!line) return;
    line.qty = Math.max(0.01, +(line.qty + delta).toFixed(2));
  }

  /** Steps a line by a whole sale pack, for shops that sell strips. */
  bumpPack(index: number, direction: 1 | -1): void {
    const line = this.lines[index];
    if (!line) return;
    const pack = this.packSizeOf(line.salePackSize);
    line.qty = Math.max(0.01, +(line.qty + pack * direction).toFixed(2));
  }

  removeLine(i: number): void {
    this.lines.splice(i, 1);
  }

  clearCart(): void {
    this.lines = [];
    this.discount = 0;
    this.tax = 0;
    this.notes = '';
    this.walkInName = '';
    this.walkInPhone = '';
    this.customer = null;
    this.customerSearch = '';
    this.customerResults = [];
    this.onCredit = false;
  }

  get lineCount(): number {
    return this.lines.length;
  }

  get itemsQty(): number {
    return this.lines.reduce((s, l) => s + l.qty, 0);
  }

  get subTotalEstimate(): number {
    return this.lines.reduce((s, l) => s + l.qty * (l.unitPrice || 0), 0);
  }

  get totalEstimate(): number {
    return Math.max(0, this.subTotalEstimate - (this.discount || 0) + (this.tax || 0));
  }

  get buyerLabel(): string {
    if (this.customer) return `${this.customer.name} · khata`;
    if (this.patientLabel) return this.patientLabel;
    return this.walkInName.trim() || 'Walk-in';
  }

  // ── Khata customer ───────────────────────────────────────────────────────────

  onCustomerSearch(value: string): void {
    this.customerSearch = value ?? '';
    const term = this.customerSearch.trim();
    if (term.length < 2) {
      this.customerResults = [];
      return;
    }
    this.customerSearching = true;
    this.api
      .getCustomers({ search: term, activeOnly: true, page: 1, pageSize: 8 })
      .pipe(
        catchError(() => of({ items: [] as PhrmyCustomer[], totalCount: 0, page: 1, pageSize: 8 })),
        finalize(() => (this.customerSearching = false)),
      )
      .subscribe((res) => {
        this.customerResults = res.items;
        this.cdr.markForCheck();
      });
  }

  pickCustomer(c: PhrmyCustomer): void {
    this.customer = c;
    this.customerSearch = '';
    this.customerResults = [];
    this.walkInName = '';
    this.walkInPhone = '';
  }

  clearCustomer(): void {
    this.customer = null;
    this.onCredit = false;
  }

  // ── Take payment ─────────────────────────────────────────────────────────────

  openPayment(): void {
    if (this.lines.length === 0) return;
    this.onCredit = false;
    // Most sales are one cash row for the whole total: the cashier types what was handed over and
    // reads the change off the dialog.
    this.payments = [{ method: 'Cash', amount: this.round(this.totalEstimate), tendered: null, referenceNo: '' }];
    this.paymentOpen = true;
  }

  setMethod(index: number, method: PhrmyPaymentMethod): void {
    const row = this.payments[index];
    if (!row) return;
    row.method = method;
    if (method !== 'Cash') row.tendered = null;
  }

  addPaymentRow(): void {
    const remaining = this.paymentRemaining;
    this.payments.push({ method: 'Cash', amount: remaining > 0 ? remaining : 0, tendered: null, referenceNo: '' });
  }

  removePaymentRow(index: number): void {
    this.payments.splice(index, 1);
    if (this.payments.length === 0 && !this.onCredit) this.addPaymentRow();
  }

  /** "The customer gave me 1,000" — change is whatever is left after the sale is covered. */
  setTendered(index: number, value: number): void {
    const row = this.payments[index];
    if (!row) return;
    row.tendered = value;
    const others = this.payments.reduce((s, p, i) => (i === index ? s : s + (p.amount || 0)), 0);
    const owed = this.round(this.totalEstimate - others);
    row.amount = this.round(Math.min(value, Math.max(0, owed)));
  }

  tenderExact(index: number): void {
    const row = this.payments[index];
    if (!row) return;
    this.setTendered(index, row.amount);
  }

  get paymentApplied(): number {
    return this.round(this.payments.reduce((s, p) => s + (p.amount || 0), 0));
  }

  /** Still to collect. Left above zero at confirm time, it goes on the khata. */
  get paymentRemaining(): number {
    return this.round(Math.max(0, this.totalEstimate - this.paymentApplied));
  }

  get paymentChange(): number {
    return this.round(this.payments.reduce((s, p) => s + Math.max(0, (p.tendered ?? 0) - (p.amount || 0)), 0));
  }

  get paymentOverpaid(): boolean {
    return this.paymentApplied > this.round(this.totalEstimate) + 0.004;
  }

  get creditShortfall(): number {
    return this.onCredit ? this.round(this.totalEstimate) : this.paymentRemaining;
  }

  /** Why an unpaid amount cannot be left on the khata, if it cannot. */
  get creditBlockedReason(): string | null {
    const owed = this.creditShortfall;
    if (owed <= 0) return null;
    if (!this.customer) return 'Choose a khata customer to leave an amount unpaid.';
    if (this.customer.creditLimit <= 0) return `${this.customer.name} is a cash-only customer.`;
    if (owed > this.customer.creditAvailable) {
      return `${this.customer.name} has only ${this.customer.creditAvailable.toFixed(2)} credit left.`;
    }
    return null;
  }

  get canConfirmPayment(): boolean {
    if (this.lines.length === 0 || this.saving || this.paymentOverpaid) return false;
    if (this.creditBlockedReason) return false;
    if (this.onCredit) return true;
    return this.payments.every((p) => (p.amount || 0) > 0 && (p.tendered == null || p.tendered >= p.amount));
  }

  toggleCredit(value: boolean): void {
    this.onCredit = value;
    if (value) {
      this.payments = [];
    } else if (this.payments.length === 0) {
      this.payments = [{ method: 'Cash', amount: this.round(this.totalEstimate), tendered: null, referenceNo: '' }];
    }
  }

  confirmPayment(): void {
    if (!this.canConfirmPayment) return;
    const payments: PhrmySalePaymentRequest[] = this.onCredit
      ? []
      : this.payments
          .filter((p) => (p.amount || 0) > 0)
          .map((p) => ({
            method: p.method,
            amount: this.round(p.amount),
            tenderedAmount: p.method === 'Cash' && p.tendered != null ? this.round(p.tendered) : null,
            referenceNo: p.referenceNo.trim() || null,
          }));
    const change = this.paymentChange;

    this.saving = true;
    this.api
      .completeSale({
        saleType: this.saleType,
        checkupId: this.checkupId,
        patientVisitId: this.visitId,
        patientId: this.patientId,
        customerId: this.customer?.id ?? null,
        customerName: this.customer ? null : this.walkInName.trim() || null,
        customerPhone: this.customer ? null : this.walkInPhone.trim() || null,
        discount: this.discount,
        tax: this.tax,
        notes: this.notes || null,
        onCredit: this.onCredit,
        payments,
        lines: this.lines.map((l) => ({
          medicineId: l.medicineId,
          qty: l.qty,
          patientMedicineId: l.patientMedicineId ?? null,
        })),
      })
      .pipe(finalize(() => (this.saving = false)))
      .subscribe({
        next: (sale) => {
          this.lastSale = sale;
          this.paymentOpen = false;
          this.clearCart();
          this.messages.add({
            severity: 'success',
            summary: `Sale ${sale.saleNo}`,
            detail:
              sale.balanceAmount > 0
                ? `${sale.total.toFixed(2)} · ${sale.balanceAmount.toFixed(2)} on khata`
                : change > 0
                  ? `${sale.total.toFixed(2)} paid · change ${change.toFixed(2)}`
                  : `${sale.total.toFixed(2)} paid`,
          });
          if (this.printAfterSale) this.print(sale, change);
          this.loadCatalog();
          this.cdr.markForCheck();
        },
        error: (err) =>
          this.messages.add({
            severity: 'error',
            summary: 'Dispense',
            detail: err?.error?.message ?? 'Sale failed.',
          }),
      });
  }

  printLastSaleReceipt(): void {
    if (this.lastSale) this.print(this.lastSale, 0);
  }

  private print(sale: PhrmySale, change: number): void {
    const head = this.letterheads.letterhead();
    const cashPayment = (sale.payments ?? []).find((p) => p.method === 'Cash' && p.amount > 0);
    const ok = printPharmacySaleReceipt(sale, {
      hospitalName: head.title,
      branchName: head.branchName,
      address: head.address,
      phone: head.phone,
      licenseNumber: head.licenseNumber,
      taxNumber: head.taxNumber,
      currency: this.formats.currencySymbol(),
      dateText: this.formats.formatDate(sale.saleDate, 'datetime'),
      cashierName: sale.cashierName ?? null,
      tendered: cashPayment?.tenderedAmount ?? null,
      change: cashPayment?.changeAmount ?? (change > 0 ? change : null),
    });
    if (!ok) {
      this.messages.add({ severity: 'warn', summary: 'Print', detail: 'Allow pop-ups to print the receipt.' });
    }
  }

  private round(value: number): number {
    return Math.round((Number(value) || 0) * 100) / 100;
  }
}
