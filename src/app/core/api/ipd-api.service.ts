import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../tokens/api-base-url.token';
import type { IpdDashboard, IpdReportSummary } from '../models/api-contracts';

@Injectable({ providedIn: 'root' })
export class IpdApiService {
  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE_URL);

  getDashboard(): Observable<IpdDashboard> {
    return this.http.get<IpdDashboard>(`${this.base}/ipd/dashboard`);
  }

  getReportSummary(fromDate?: string, toDate?: string): Observable<IpdReportSummary> {
    let params = new HttpParams();
    if (fromDate) params = params.set('fromDate', fromDate);
    if (toDate) params = params.set('toDate', toDate);
    return this.http.get<IpdReportSummary>(`${this.base}/ipd/reports/summary`, { params });
  }
}
