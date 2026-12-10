import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { API_BASE_URL } from '../tokens/api-base-url.token';
import type {
  AttendanceRegister,
  AttendanceSummary,
  SaveAttendanceRegisterRequest,
  CreateExpenseRequest,
  CreateHrDepartmentRequest,
  CreateStaffProfileRequest,
  Expense,
  ExpenseCategory,
  ExpensePagedResult,
  HrDashboard,
  HrDepartment,
  HrExpenseSummary,
  HrStaffSummary,
  PagedResponse,
  RejectExpenseRequest,
  StaffProfile,
  UpdateExpenseRequest,
  UpdateHrDepartmentRequest,
  UpdateStaffProfileRequest,
  AvailableUser,
} from '../models/api-contracts';

@Injectable({ providedIn: 'root' })
export class HrApiService {
  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE_URL);

  getDepartments(page = 1, pageSize = 100): Observable<HrDepartment[]> {
    const params = new HttpParams().set('page', page).set('pageSize', pageSize);
    return this.http
      .get<PagedResponse<HrDepartment>>(`${this.base}/hr/departments`, { params })
      .pipe(map((res) => res.items ?? []));
  }

  createDepartment(body: CreateHrDepartmentRequest): Observable<HrDepartment> {
    return this.http.post<HrDepartment>(`${this.base}/hr/departments`, body);
  }

  updateDepartment(id: number, body: UpdateHrDepartmentRequest): Observable<HrDepartment> {
    return this.http.put<HrDepartment>(`${this.base}/hr/departments/${id}`, body);
  }

  deleteDepartment(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/hr/departments/${id}`);
  }

  getStaff(q: { page?: number; pageSize?: number } = {}): Observable<PagedResponse<StaffProfile>> {
    let params = new HttpParams();
    if (q.page) params = params.set('page', q.page);
    if (q.pageSize) params = params.set('pageSize', q.pageSize);
    return this.http.get<PagedResponse<StaffProfile>>(`${this.base}/hr/staff`, { params });
  }

  getAvailableUsers(): Observable<AvailableUser[]> {
    return this.http.get<AvailableUser[]>(`${this.base}/hr/staff/available-users`);
  }

  createStaff(body: CreateStaffProfileRequest): Observable<StaffProfile> {
    return this.http.post<StaffProfile>(`${this.base}/hr/staff`, body);
  }

  updateStaff(id: number, body: UpdateStaffProfileRequest): Observable<StaffProfile> {
    return this.http.put<StaffProfile>(`${this.base}/hr/staff/${id}`, body);
  }

  deleteStaff(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/hr/staff/${id}`);
  }

  getExpenseCategories(): Observable<ExpenseCategory[]> {
    return this.http.get<ExpenseCategory[]>(`${this.base}/hr/expense-categories`);
  }

  getExpenses(q: {
    fromDate?: string;
    toDate?: string;
    status?: string;
    categoryId?: number;
    page?: number;
    pageSize?: number;
  } = {}): Observable<ExpensePagedResult> {
    let params = new HttpParams();
    if (q.fromDate) params = params.set('fromDate', q.fromDate);
    if (q.toDate) params = params.set('toDate', q.toDate);
    if (q.status) params = params.set('status', q.status);
    if (q.categoryId) params = params.set('categoryId', q.categoryId);
    if (q.page) params = params.set('page', q.page);
    if (q.pageSize) params = params.set('pageSize', q.pageSize);
    return this.http.get<ExpensePagedResult>(`${this.base}/hr/expenses`, { params });
  }

  createExpense(body: CreateExpenseRequest): Observable<Expense> {
    return this.http.post<Expense>(`${this.base}/hr/expenses`, body);
  }

  updateExpense(id: number, body: UpdateExpenseRequest): Observable<Expense> {
    return this.http.put<Expense>(`${this.base}/hr/expenses/${id}`, body);
  }

  submitExpense(id: number): Observable<Expense> {
    return this.http.post<Expense>(`${this.base}/hr/expenses/${id}/submit`, {});
  }

  approveExpense(id: number): Observable<Expense> {
    return this.http.post<Expense>(`${this.base}/hr/expenses/${id}/approve`, {});
  }

  rejectExpense(id: number, body: RejectExpenseRequest): Observable<Expense> {
    return this.http.post<Expense>(`${this.base}/hr/expenses/${id}/reject`, body);
  }

  getDashboard(): Observable<HrDashboard> {
    return this.http.get<HrDashboard>(`${this.base}/hr/dashboard`);
  }

  getExpenseSummary(fromDate?: string, toDate?: string): Observable<HrExpenseSummary> {
    let params = new HttpParams();
    if (fromDate) params = params.set('fromDate', fromDate);
    if (toDate) params = params.set('toDate', toDate);
    return this.http.get<HrExpenseSummary>(`${this.base}/hr/reports/expense-summary`, { params });
  }

  getStaffSummary(): Observable<HrStaffSummary> {
    return this.http.get<HrStaffSummary>(`${this.base}/hr/reports/staff-summary`);
  }

  /** Daily register; `date` is the branch-local YYYY-MM-DD (default: branch today). */
  getAttendanceRegister(date?: string, hrDepartmentId?: number | null): Observable<AttendanceRegister> {
    let params = new HttpParams();
    if (date) params = params.set('date', date);
    if (hrDepartmentId) params = params.set('hrDepartmentId', hrDepartmentId);
    return this.http.get<AttendanceRegister>(`${this.base}/hr/attendance/register`, { params });
  }

  saveAttendanceRegister(body: SaveAttendanceRegisterRequest): Observable<AttendanceRegister> {
    return this.http.put<AttendanceRegister>(`${this.base}/hr/attendance/register`, body);
  }

  getAttendanceSummary(fromDate?: string, toDate?: string, hrDepartmentId?: number | null): Observable<AttendanceSummary> {
    let params = new HttpParams();
    if (fromDate) params = params.set('fromDate', fromDate);
    if (toDate) params = params.set('toDate', toDate);
    if (hrDepartmentId) params = params.set('hrDepartmentId', hrDepartmentId);
    return this.http.get<AttendanceSummary>(`${this.base}/hr/attendance/summary`, { params });
  }
}
