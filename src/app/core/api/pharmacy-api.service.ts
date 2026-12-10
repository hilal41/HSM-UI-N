import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../tokens/api-base-url.token';
import type {
  BillingCashSession,
  CloseBillingCashSessionRequest,
  CreatePhrmyGoodsReceiptRequest,
  CreatePhrmyPurchaseOrderRequest,
  CreatePhrmyReturnRequest,
  CreatePhrmySaleRequest,
  OpenBillingCashSessionRequest,
  PagedResponse,
  PhrmyBatch,
  PhrmyCounterSummary,
  PhrmyCustomer,
  PhrmyCustomerPayment,
  PhrmyCustomerPaymentRequest,
  PhrmyCustomerRequest,
  PhrmyCustomerStatement,
  PhrmyDashboard,
  PhrmyGoodsReceipt,
  PhrmyPosItem,
  PhrmyPurchaseOrder,
  PhrmyReturn,
  PhrmyRxQueueItem,
  PhrmySale,
  PhrmySalesReportRow,
  PhrmyStockMovementReportRow,
  PhrmyStockRow,
  PhrmySupplier,
  PhrmySupplierRequest,
} from '../models/api-contracts';

@Injectable({ providedIn: 'root' })
export class PharmacyApiService {
  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE_URL);

  // Suppliers
  getSuppliers(q: { search?: string; page?: number; pageSize?: number; activeOnly?: boolean } = {}) {
    return this.http.get<PagedResponse<PhrmySupplier>>(`${this.base}/pharmacy/suppliers`, {
      params: this.pageParams(q),
    });
  }
  createSupplier(body: PhrmySupplierRequest) {
    return this.http.post<PhrmySupplier>(`${this.base}/pharmacy/suppliers`, body);
  }
  updateSupplier(id: number, body: PhrmySupplierRequest) {
    return this.http.put<PhrmySupplier>(`${this.base}/pharmacy/suppliers/${id}`, body);
  }
  deleteSupplier(id: number) {
    return this.http.delete<void>(`${this.base}/pharmacy/suppliers/${id}`);
  }

  // Stock
  getStock(q: { search?: string; lowStockOnly?: boolean; page?: number; pageSize?: number } = {}) {
    let params = this.pageParams(q);
    if (q.lowStockOnly) params = params.set('lowStockOnly', 'true');
    return this.http.get<PagedResponse<PhrmyStockRow>>(`${this.base}/pharmacy/stock`, { params });
  }
  getBatches(medicineId?: number, expiringBefore?: string) {
    let params = new HttpParams();
    if (medicineId) params = params.set('medicineId', String(medicineId));
    if (expiringBefore) params = params.set('expiringBefore', expiringBefore);
    return this.http.get<PhrmyBatch[]>(`${this.base}/pharmacy/batches`, { params });
  }
  /** Paged batches, for lists that would otherwise pull every lot in the store. */
  getBatchesPaged(
    q: { medicineId?: number; expiringBefore?: string; expiredOnly?: boolean; page?: number; pageSize?: number } = {},
  ) {
    let params = new HttpParams()
      .set('page', String(q.page ?? 1))
      .set('pageSize', String(q.pageSize ?? 20));
    if (q.medicineId) params = params.set('medicineId', String(q.medicineId));
    if (q.expiringBefore) params = params.set('expiringBefore', q.expiringBefore);
    if (q.expiredOnly) params = params.set('expiredOnly', 'true');
    return this.http.get<PagedResponse<PhrmyBatch>>(`${this.base}/pharmacy/stock/batches`, { params });
  }
  getStockValue() {
    return this.http.get<{ stockValueCost: number; stockValueSale: number; expiredStockValue: number }>(
      `${this.base}/pharmacy/stock/value`,
    );
  }
  adjustStock(body: { batchId: number; qtyDelta: number; reason: string }) {
    return this.http.post<void>(`${this.base}/pharmacy/stock/adjustments`, body);
  }

  // Purchases
  getPurchaseOrders(q: { search?: string; page?: number; pageSize?: number } = {}) {
    return this.http.get<PagedResponse<PhrmyPurchaseOrder>>(`${this.base}/pharmacy/purchase-orders`, {
      params: this.pageParams(q),
    });
  }
  createPurchaseOrder(body: CreatePhrmyPurchaseOrderRequest) {
    return this.http.post<PhrmyPurchaseOrder>(`${this.base}/pharmacy/purchase-orders`, body);
  }
  submitPurchaseOrder(id: number) {
    return this.http.post<PhrmyPurchaseOrder>(`${this.base}/pharmacy/purchase-orders/${id}/submit`, {});
  }
  cancelPurchaseOrder(id: number) {
    return this.http.post<PhrmyPurchaseOrder>(`${this.base}/pharmacy/purchase-orders/${id}/cancel`, {});
  }
  getGoodsReceipts(q: { search?: string; page?: number; pageSize?: number } = {}) {
    return this.http.get<PagedResponse<PhrmyGoodsReceipt>>(`${this.base}/pharmacy/goods-receipts`, {
      params: this.pageParams(q),
    });
  }
  createGoodsReceipt(body: CreatePhrmyGoodsReceiptRequest) {
    return this.http.post<PhrmyGoodsReceipt>(`${this.base}/pharmacy/goods-receipts`, body);
  }

  // Dispense / sales
  getRxQueue(q: { search?: string; page?: number; pageSize?: number } = {}) {
    return this.http.get<PagedResponse<PhrmyRxQueueItem>>(`${this.base}/pharmacy/rx-queue`, {
      params: this.pageParams(q),
    });
  }
  getSales(q: { search?: string; page?: number; pageSize?: number } = {}) {
    return this.http.get<PagedResponse<PhrmySale>>(`${this.base}/pharmacy/sales`, {
      params: this.pageParams(q),
    });
  }
  getSale(id: number) {
    return this.http.get<PhrmySale>(`${this.base}/pharmacy/sales/${id}`);
  }
  completeSale(body: CreatePhrmySaleRequest) {
    return this.http.post<PhrmySale>(`${this.base}/pharmacy/sales`, body);
  }
  /** Voids a sale rung up by mistake: stock back, payments reversed, khata cleared. */
  cancelSale(id: number, reason: string) {
    return this.http.post<PhrmySale>(`${this.base}/pharmacy/sales/${id}/cancel`, { reason });
  }

  // Counter product lookup (searched and paged on the server)
  getPosItems(q: { search?: string; category?: string; inStockOnly?: boolean; page?: number; pageSize?: number } = {}) {
    let params = new HttpParams()
      .set('page', String(q.page ?? 1))
      .set('pageSize', String(q.pageSize ?? 20));
    if (q.search) params = params.set('search', q.search);
    if (q.category) params = params.set('category', q.category);
    if (q.inStockOnly) params = params.set('inStockOnly', 'true');
    return this.http.get<PagedResponse<PhrmyPosItem>>(`${this.base}/pharmacy/pos/items`, { params });
  }
  /** Exact barcode / shop-code hit, for a scanner. */
  lookupPosItem(code: string) {
    return this.http.get<PhrmyPosItem>(`${this.base}/pharmacy/pos/lookup`, {
      params: new HttpParams().set('code', code),
    });
  }

  // Returns
  getReturns(q: { search?: string; page?: number; pageSize?: number } = {}) {
    return this.http.get<PagedResponse<PhrmyReturn>>(`${this.base}/pharmacy/returns`, {
      params: this.pageParams(q),
    });
  }
  getReturn(id: number) {
    return this.http.get<PhrmyReturn>(`${this.base}/pharmacy/returns/${id}`);
  }
  createReturn(body: CreatePhrmyReturnRequest) {
    return this.http.post<PhrmyReturn>(`${this.base}/pharmacy/returns`, body);
  }

  // Customers (khata)
  getCustomers(
    q: { search?: string; activeOnly?: boolean; withBalanceOnly?: boolean; page?: number; pageSize?: number } = {},
  ) {
    let params = this.pageParams(q);
    if (q.withBalanceOnly) params = params.set('withBalanceOnly', 'true');
    return this.http.get<PagedResponse<PhrmyCustomer>>(`${this.base}/pharmacy/customers`, { params });
  }
  getCustomer(id: number) {
    return this.http.get<PhrmyCustomer>(`${this.base}/pharmacy/customers/${id}`);
  }
  getCustomerStatement(id: number) {
    return this.http.get<PhrmyCustomerStatement>(`${this.base}/pharmacy/customers/${id}/statement`);
  }
  createCustomer(body: PhrmyCustomerRequest) {
    return this.http.post<PhrmyCustomer>(`${this.base}/pharmacy/customers`, body);
  }
  updateCustomer(id: number, body: PhrmyCustomerRequest) {
    return this.http.put<PhrmyCustomer>(`${this.base}/pharmacy/customers/${id}`, body);
  }
  deleteCustomer(id: number) {
    return this.http.delete<void>(`${this.base}/pharmacy/customers/${id}`);
  }
  receiveCustomerPayment(body: PhrmyCustomerPaymentRequest) {
    return this.http.post<PhrmyCustomerPayment>(`${this.base}/pharmacy/customers/payments`, body);
  }
  getCustomerPayments(q: { customerId?: number; search?: string; page?: number; pageSize?: number } = {}) {
    let params = this.pageParams(q);
    if (q.customerId) params = params.set('customerId', String(q.customerId));
    return this.http.get<PagedResponse<PhrmyCustomerPayment>>(`${this.base}/pharmacy/customers/payments`, { params });
  }

  // Counter: shift control and the Z-report. The drawer is the platform's cash session.
  getCounterSessions(businessDate?: string) {
    let params = new HttpParams();
    if (businessDate) params = params.set('businessDate', businessDate);
    return this.http.get<BillingCashSession[]>(`${this.base}/pharmacy/counter/sessions`, { params });
  }
  getMyShift() {
    return this.http.get<BillingCashSession>(`${this.base}/pharmacy/counter/my-shift`);
  }
  getCounterDay(businessDate?: string) {
    let params = new HttpParams();
    if (businessDate) params = params.set('businessDate', businessDate);
    return this.http.get<BillingCashSession>(`${this.base}/pharmacy/counter/day`, { params });
  }
  openCounterDay(body: OpenBillingCashSessionRequest) {
    return this.http.post<BillingCashSession>(`${this.base}/pharmacy/counter/day/open`, body);
  }
  openCounterShift(body: OpenBillingCashSessionRequest) {
    return this.http.post<BillingCashSession>(`${this.base}/pharmacy/counter/shift/open`, body);
  }
  closeCounterShift(id: number, body: CloseBillingCashSessionRequest) {
    return this.http.post<BillingCashSession>(`${this.base}/pharmacy/counter/shift/${id}/close`, body);
  }
  closeCounterDay(id: number, body: CloseBillingCashSessionRequest) {
    return this.http.post<BillingCashSession>(`${this.base}/pharmacy/counter/day/${id}/close`, body);
  }
  getCounterSummary(q: { cashSessionId?: number; businessDate?: string } = {}) {
    let params = new HttpParams();
    if (q.cashSessionId) params = params.set('cashSessionId', String(q.cashSessionId));
    if (q.businessDate) params = params.set('businessDate', q.businessDate);
    return this.http.get<PhrmyCounterSummary>(`${this.base}/pharmacy/counter/summary`, { params });
  }

  // Reports
  getDashboard(period: 'today' | 'week' | 'month' = 'week'): Observable<PhrmyDashboard> {
    return this.http.get<PhrmyDashboard>(`${this.base}/pharmacy/dashboard`, {
      params: new HttpParams().set('period', period),
    });
  }
  getExpiring(withinDays = 90) {
    return this.http.get<PhrmyBatch[]>(`${this.base}/pharmacy/alerts/expiring`, {
      params: new HttpParams().set('withinDays', String(withinDays)),
    });
  }
  getLowStock() {
    return this.http.get<PhrmyStockRow[]>(`${this.base}/pharmacy/alerts/low-stock`);
  }
  getSalesReport(from: string, to: string) {
    return this.http.get<PhrmySalesReportRow[]>(`${this.base}/pharmacy/reports/sales`, {
      params: new HttpParams().set('from', from).set('to', to),
    });
  }
  getStockMovements(from: string, to: string) {
    return this.http.get<PhrmyStockMovementReportRow[]>(`${this.base}/pharmacy/reports/stock-movement`, {
      params: new HttpParams().set('from', from).set('to', to),
    });
  }

  private pageParams(q: { search?: string; page?: number; pageSize?: number; activeOnly?: boolean }): HttpParams {
    let params = new HttpParams();
    if (q.search) params = params.set('search', q.search);
    params = params.set('page', String(q.page ?? 1));
    params = params.set('pageSize', String(q.pageSize ?? 20));
    if (q.activeOnly) params = params.set('activeOnly', 'true');
    return params;
  }
}
