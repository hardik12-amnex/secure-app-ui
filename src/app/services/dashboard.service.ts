import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiResponse } from './auth.service';

const API_BASE = 'http://localhost:8081/api';

@Injectable({ providedIn: 'root' })
export class DashboardService {

  constructor(private http: HttpClient) {}

  /** Health check (public endpoint) */
  health(): Observable<ApiResponse<any>> {
    return this.http.get<ApiResponse<any>>(
      `${API_BASE}/health`
    );
  }

  /** Dashboard data (requires auth + DPoP) */
  getDashboard(): Observable<ApiResponse<any>> {
    return this.http.get<ApiResponse<any>>(
      `${API_BASE}/dashboard`,
      { withCredentials: true }
    );
  }

  /** Admin users (requires ROLE_ADMIN + DPoP) */
  getAdminUsers(): Observable<ApiResponse<any>> {
    return this.http.get<ApiResponse<any>>(
      `${API_BASE}/admin/users`,
      { withCredentials: true }
    );
  }
}
