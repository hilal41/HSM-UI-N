import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { DialogModule } from 'primeng/dialog';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { finalize } from 'rxjs';
import { MedicinesApiService } from '../../../core/api/medicines-api.service';
import { PharmacyApiService } from '../../../core/api/pharmacy-api.service';
import type { Medicine, PhrmyGoodsReceipt, PhrmyPurchaseOrder, PhrmySupplier } from '../../../core/models/api-contracts';
import { HmsCrudEmptyStateComponent } from '../../../shared/components/hms-crud-empty-state/hms-crud-empty-state.component';
import {
  HmsFilterChipsComponent,
  type HmsFilterChip,
} from '../../../shared/components/hms-filter-chips/hms-filter-chips.component';
import { HmsTableLoadingBodyComponent } from '../../../shared/components/hms-table-loading-body/hms-table-loading-body.component';
import { SurfacePanelComponent } from '../../../shared/components/surface-panel/surface-panel.component';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { branchTodayYmd } from '../../../shared/utils/branch-calendar-date.util';
import { HmsDatePipe } from '../../../shared/pipes/hms-date.pipe';

interface GrnDraftLine {
  medicineId: number;
  medicineName: string;
  batchNumber: string;
  expiryDate: string;
  /** Quantity as typed: packs when `inPacks`, otherwise base units. */
  qty: number;
  /** Cost of one pack when `inPacks`, otherwise of one base unit. */
  unitCost: number;
  /** The storekeeper typed packs (boxes), the way the delivery note reads. */
  inPacks: boolean;
  /** Base units in one purchase pack, for the "= 200 tablets" hint. */
  packSize: number;
  purchaseUnit?: string | null;
}

/** A line of a purchase order being drafted. */
interface PoDraftLine {
  medicineId: number;
  medicineName: string;
  qty: number;
  unitCost: number;
  inPacks: boolean;
  packSize: number;
  purchaseUnit?: string | null;
}

@Component({
  selector: 'app-pharmacy-purchases-page',
  imports: [
    HmsDatePipe,
    DatePipe,
    DecimalPipe,
    FormsModule,
    SurfacePanelComponent,
    HmsCrudEmptyStateComponent,
    HmsFilterChipsComponent,
    HmsTableLoadingBodyComponent,
    DialogModule,
    TableModule,
    ButtonModule,
    InputTextModule,
    InputNumberModule,
    SelectModule,
    TagModule,
  ],
  templateUrl: './purchases.page.html',
  styleUrl: './purchases.page.scss',
})
export class PharmacyPurchasesPage implements OnInit {
  private readonly api = inject(PharmacyApiService);
  private readonly session = inject(AuthSessionService);
  private readonly medicinesApi = inject(MedicinesApiService);
  private readonly messages = inject(MessageService);
  private readonly cdr = inject(ChangeDetectorRef);

  suppliers: PhrmySupplier[] = [];
  medicines: Medicine[] = [];
  receipts: PhrmyGoodsReceipt[] = [];
  orders: PhrmyPurchaseOrder[] = [];
  historyTab: 'receipts' | 'orders' = 'receipts';
  historyLoading = false;
  historySearch = '';
  selectedReceipt: PhrmyGoodsReceipt | null = null;

  saving = false;
  supplierId: number | null = null;
  receiptDate = branchTodayYmd(this.session.branchTimeZone());
  invoiceNo = '';
  lineMedicineId: number | null = null;
  lineBatch = '';
  lineExpiry = '';
  lineQty = 1;
  lineCost = 0;
  lines: GrnDraftLine[] = [];
  postTried = false;
  /** Default entry mode for new lines: most deliveries arrive in packs. */
  enterInPacks = true;
  /** The purchase order this delivery is against, when it was started from one. */
  againstOrder: PhrmyPurchaseOrder | null = null;

  // ── Purchase order being drafted ───────────────────────────────────────────
  orderDialogOpen = false;
  orderSaving = false;
  orderSupplierId: number | null = null;
  orderDate = branchTodayYmd(this.session.branchTimeZone());
  orderNotes = '';
  orderLineMedicineId: number | null = null;
  orderLineQty = 1;
  orderLineCost = 0;
  orderLines: PoDraftLine[] = [];
  orderTried = false;

  ngOnInit(): void {
    this.api.getSuppliers({ page: 1, pageSize: 200, activeOnly: true }).subscribe({
      next: (res) => {
        this.suppliers = res.items;
        this.cdr.markForCheck();
      },
    });
    this.medicinesApi.getPaged({ page: 1, pageSize: 300, activeOnly: true }).subscribe({
      next: (res) => {
        this.medicines = res.items;
        this.cdr.markForCheck();
      },
    });
    this.loadHistory();
  }

  get supplierName(): string {
    return this.suppliers.find((x) => x.id === this.supplierId)?.name ?? '';
  }

  get historyChips(): HmsFilterChip<'receipts' | 'orders'>[] {
    return [
      { label: 'Receipts', value: 'receipts' },
      { label: 'Purchase orders', value: 'orders' },
    ];
  }

  receiptTotal(row: PhrmyGoodsReceipt): number {
    return (row.lines ?? []).reduce((sum, l) => sum + l.qty * (l.unitCost || 0), 0);
  }

  orderTotal(row: PhrmyPurchaseOrder): number {
    return (row.lines ?? []).reduce((sum, l) => sum + l.orderedQty * (l.unitCost || 0), 0);
  }

  /** Base units in one purchase pack for a medicine. Never zero. */
  packSizeFor(medicineId: number | null): number {
    const med = this.medicines.find((m) => m.id === medicineId);
    const size = med?.purchasePackSize;
    return size && size > 0 ? size : 1;
  }

  purchaseUnitFor(medicineId: number | null): string | null {
    return this.medicines.find((m) => m.id === medicineId)?.purchaseUnit ?? null;
  }

  /** Base units a line adds to stock — what the server will store. */
  baseQty(line: GrnDraftLine | PoDraftLine): number {
    return line.inPacks ? line.qty * line.packSize : line.qty;
  }

  lineValue(line: GrnDraftLine | PoDraftLine): number {
    return line.qty * (line.unitCost || 0);
  }

  get linesTotal(): number {
    return this.lines.reduce((s, l) => s + this.lineValue(l), 0);
  }

  get linesQty(): number {
    return this.lines.reduce((s, l) => s + this.baseQty(l), 0);
  }

  get orderLinesTotal(): number {
    return this.orderLines.reduce((s, l) => s + this.lineValue(l), 0);
  }

  get canSaveOrder(): boolean {
    return !!this.orderSupplierId && this.orderLines.length > 0 && !this.orderSaving;
  }

  get canSave(): boolean {
    return !!this.supplierId && this.lines.length > 0 && !this.saving;
  }

  setHistoryTab(tab: 'receipts' | 'orders'): void {
    if (tab !== 'receipts' && tab !== 'orders') return;
    this.historyTab = tab;
    this.selectedReceipt = null;
    this.loadHistory();
  }

  loadHistory(): void {
    this.historyLoading = true;
    const q = this.historySearch.trim() || undefined;
    const done = () => {
      this.historyLoading = false;
      this.cdr.markForCheck();
    };

    if (this.historyTab === 'receipts') {
      this.api
        .getGoodsReceipts({ search: q, page: 1, pageSize: 30 })
        .pipe(finalize(done))
        .subscribe({
          next: (res) => {
            this.receipts = res.items;
            if (this.selectedReceipt) {
              this.selectedReceipt = res.items.find((r) => r.id === this.selectedReceipt!.id) ?? null;
            }
          },
        });
    } else {
      this.api
        .getPurchaseOrders({ search: q, page: 1, pageSize: 30 })
        .pipe(finalize(done))
        .subscribe({
          next: (res) => (this.orders = res.items),
        });
    }
  }

  selectReceipt(row: PhrmyGoodsReceipt): void {
    this.selectedReceipt = row;
  }

  clearSelection(): void {
    this.selectedReceipt = null;
  }

  onMedicinePicked(): void {
    const med = this.medicines.find((m) => m.id === this.lineMedicineId);
    if (med?.purchasePrice != null && this.lineCost === 0) {
      this.lineCost = med.purchasePrice;
    }
  }

  addLine(): void {
    const med = this.medicines.find((m) => m.id === this.lineMedicineId);
    if (!med || !this.lineBatch.trim() || !this.lineExpiry || this.lineQty <= 0) {
      this.messages.add({
        severity: 'warn',
        summary: 'Missing details',
        detail: 'Choose medicine, batch, expiry, and quantity.',
      });
      return;
    }

    const existing = this.lines.findIndex(
      (l) => l.medicineId === med.id && l.batchNumber.toLowerCase() === this.lineBatch.trim().toLowerCase(),
    );
    if (existing >= 0) {
      this.lines[existing].qty += this.lineQty;
      this.lines[existing].unitCost = this.lineCost;
      this.lines[existing].expiryDate = this.lineExpiry;
    } else {
      this.lines.push({
        medicineId: med.id,
        medicineName: med.medicineName,
        batchNumber: this.lineBatch.trim(),
        expiryDate: this.lineExpiry,
        qty: this.lineQty,
        unitCost: this.lineCost,
        inPacks: this.enterInPacks && this.packSizeFor(med.id) > 1,
        packSize: this.packSizeFor(med.id),
        purchaseUnit: med.purchaseUnit ?? null,
      });
    }

    this.lineMedicineId = null;
    this.lineBatch = '';
    this.lineExpiry = '';
    this.lineQty = 1;
    this.lineCost = 0;
  }

  bumpQty(index: number, delta: number): void {
    const line = this.lines[index];
    if (!line) return;
    line.qty = Math.max(0.01, +(line.qty + delta).toFixed(2));
  }

  removeLine(index: number): void {
    this.lines.splice(index, 1);
  }

  clearDraft(): void {
    this.lines = [];
    this.againstOrder = null;
    this.invoiceNo = '';
    this.lineMedicineId = null;
    this.lineBatch = '';
    this.lineExpiry = '';
    this.lineQty = 1;
    this.lineCost = 0;
    this.postTried = false;
  }

  saveReceipt(): void {
    this.postTried = true;
    if (!this.supplierId) {
      this.messages.add({ severity: 'warn', summary: 'Missing supplier', detail: 'Choose who delivered the goods.' });
      return;
    }
    if (!this.canSave) return;
    this.saving = true;
    this.api
      .createGoodsReceipt({
        supplierId: this.supplierId,
        receiptDate: this.receiptDate,
        invoiceNo: this.invoiceNo || null,
        purchaseOrderId: this.againstOrder?.id ?? null,
        lines: this.lines.map((l) => ({
          medicineId: l.medicineId,
          batchNumber: l.batchNumber,
          expiryDate: l.expiryDate,
          // Packs and per-pack cost go up as they were typed; the server converts once with the
          // medicine's pack size, so the delivery note and the stock ledger cannot disagree.
          qty: l.inPacks ? undefined : l.qty,
          packQty: l.inPacks ? l.qty : null,
          unitCost: l.unitCost,
        })),
      })
      .pipe(finalize(() => (this.saving = false)))
      .subscribe({
        next: (created) => {
          this.messages.add({
            severity: 'success',
            summary: 'Stock updated',
            detail: `Receipt ${created.receiptNo} saved.`,
          });
          this.clearDraft();
          this.historyTab = 'receipts';
          this.loadHistory();
          this.cdr.markForCheck();
        },
        error: (err) =>
          this.messages.add({
            severity: 'error',
            summary: 'Receive failed',
            detail: err?.error?.message ?? 'Could not save receipt.',
          }),
      });
  }

  submitOrder(id: number, event: Event): void {
    event.stopPropagation();
    this.api.submitPurchaseOrder(id).subscribe({
      next: () => {
        this.messages.add({ severity: 'success', summary: 'Order submitted', detail: 'Purchase order sent.' });
        this.loadHistory();
      },
      error: (err) =>
        this.messages.add({
          severity: 'error',
          summary: 'Submit failed',
          detail: err?.error?.message ?? 'Could not submit order.',
        }),
    });
  }

  orderSeverity(status: string): 'success' | 'info' | 'warn' | 'secondary' | 'danger' {
    switch (status) {
      case 'Draft':
        return 'warn';
      case 'Ordered':
        return 'info';
      case 'Partial':
        return 'warn';
      case 'Received':
        return 'success';
      case 'Cancelled':
        return 'danger';
      default:
        return 'secondary';
    }
  }

  /** What is still outstanding on an order line, in base units. */
  outstandingQty(line: { orderedQty: number; receivedQty?: number }): number {
    return Math.max(0, line.orderedQty - (line.receivedQty ?? 0));
  }

  // -- Drafting a purchase order ---------------------------------------------

  openOrderDialog(): void {
    this.orderSupplierId = this.supplierId ?? null;
    this.orderDate = branchTodayYmd(this.session.branchTimeZone());
    this.orderNotes = '';
    this.orderLines = [];
    this.orderLineMedicineId = null;
    this.orderLineQty = 1;
    this.orderLineCost = 0;
    this.orderTried = false;
    this.orderDialogOpen = true;
  }

  onOrderMedicinePicked(): void {
    const med = this.medicines.find((m) => m.id === this.orderLineMedicineId);
    if (!med) return;
    const packSize = this.packSizeFor(med.id);
    const inPacks = this.enterInPacks && packSize > 1;
    // Suggest what the shop last paid, per pack when ordering by the pack.
    if (med.purchasePrice != null && this.orderLineCost === 0) {
      this.orderLineCost = inPacks ? med.purchasePrice * packSize : med.purchasePrice;
    }
  }

  addOrderLine(): void {
    const med = this.medicines.find((m) => m.id === this.orderLineMedicineId);
    if (!med || this.orderLineQty <= 0) {
      this.messages.add({
        severity: 'warn',
        summary: 'Missing details',
        detail: 'Choose a medicine and a quantity.',
      });
      return;
    }
    const packSize = this.packSizeFor(med.id);
    const existing = this.orderLines.findIndex((l) => l.medicineId === med.id);
    if (existing >= 0) {
      this.orderLines[existing].qty += this.orderLineQty;
      this.orderLines[existing].unitCost = this.orderLineCost;
    } else {
      this.orderLines.push({
        medicineId: med.id,
        medicineName: med.medicineName,
        qty: this.orderLineQty,
        unitCost: this.orderLineCost,
        inPacks: this.enterInPacks && packSize > 1,
        packSize,
        purchaseUnit: med.purchaseUnit ?? null,
      });
    }
    this.orderLineMedicineId = null;
    this.orderLineQty = 1;
    this.orderLineCost = 0;
  }

  removeOrderLine(index: number): void {
    this.orderLines.splice(index, 1);
  }

  saveOrder(submit: boolean): void {
    this.orderTried = true;
    if (!this.canSaveOrder || !this.orderSupplierId) return;
    this.orderSaving = true;
    this.api
      .createPurchaseOrder({
        supplierId: this.orderSupplierId,
        orderDate: this.orderDate,
        notes: this.orderNotes.trim() || null,
        lines: this.orderLines.map((l) => ({
          medicineId: l.medicineId,
          orderedQty: l.inPacks ? undefined : l.qty,
          packQty: l.inPacks ? l.qty : null,
          unitCost: l.unitCost,
        })),
      })
      .subscribe({
        next: (created) => {
          const done = () => {
            this.orderSaving = false;
            this.orderDialogOpen = false;
            this.historyTab = 'orders';
            this.loadHistory();
            this.cdr.markForCheck();
          };
          if (submit) {
            // Draft then Ordered in one go: the shop wants it sent to the distributor now.
            this.api.submitPurchaseOrder(created.id).subscribe({
              next: () => {
                this.messages.add({
                  severity: 'success',
                  summary: 'Order placed',
                  detail: `${created.orderNo} sent to ${created.supplierName}.`,
                });
                done();
              },
              error: () => {
                this.messages.add({
                  severity: 'warn',
                  summary: 'Saved as draft',
                  detail: `${created.orderNo} was saved but could not be submitted.`,
                });
                done();
              },
            });
          } else {
            this.messages.add({ severity: 'success', summary: 'Draft saved', detail: `${created.orderNo} saved.` });
            done();
          }
        },
        error: (err) => {
          this.orderSaving = false;
          this.messages.add({
            severity: 'error',
            summary: 'Order failed',
            detail: err?.error?.message ?? 'Could not create the purchase order.',
          });
        },
      });
  }

  cancelOrder(id: number, event: Event): void {
    event.stopPropagation();
    this.api.cancelPurchaseOrder(id).subscribe({
      next: () => {
        this.messages.add({ severity: 'success', summary: 'Order cancelled', detail: 'The order was cancelled.' });
        this.loadHistory();
      },
      error: (err) =>
        this.messages.add({
          severity: 'error',
          summary: 'Cancel failed',
          detail: err?.error?.message ?? 'Could not cancel the order.',
        }),
    });
  }

  /**
   * Starts a goods receipt from an order: every line's outstanding quantity is loaded into the
   * draft, so a part delivery is one edit away and the order ends up Partial rather than closed.
   */
  receiveAgainstOrder(order: PhrmyPurchaseOrder, event: Event): void {
    event.stopPropagation();
    this.againstOrder = order;
    this.supplierId = order.supplierId;
    this.invoiceNo = '';
    this.lines = (order.lines ?? [])
      .filter((l) => this.outstandingQty(l) > 0)
      .map((l) => {
        const packSize = l.packSize && l.packSize > 0 ? l.packSize : this.packSizeFor(l.medicineId);
        const outstanding = this.outstandingQty(l);
        const inPacks = packSize > 1 && outstanding % packSize === 0;
        return {
          medicineId: l.medicineId,
          medicineName: l.medicineName,
          batchNumber: '',
          expiryDate: '',
          qty: inPacks ? outstanding / packSize : outstanding,
          unitCost: inPacks ? l.unitCost * packSize : l.unitCost,
          inPacks,
          packSize,
          purchaseUnit: l.purchaseUnit ?? this.purchaseUnitFor(l.medicineId),
        };
      });
    this.messages.add({
      severity: 'info',
      summary: `Receiving ${order.orderNo}`,
      detail: 'Fill in the batch number and expiry from each pack, then post the receipt.',
    });
  }
}
