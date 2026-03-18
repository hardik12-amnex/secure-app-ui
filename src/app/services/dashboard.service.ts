import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiResponse } from './auth.service';
import { environment } from '../../environments/environment';

const API_BASE = environment.apiUrl;

@Injectable({ providedIn: 'root' })
export class DashboardService {

  constructor(private http: HttpClient) {}

  /** Health check (public endpoint — no auth required) */
  health(): Observable<ApiResponse<any>> {
    return this.http.get<ApiResponse<any>>(`${API_BASE}/health`);
  }

  /** Dashboard data (requires HttpOnly JWT cookie + DPoP proof) */
  getDashboard(): Observable<ApiResponse<any>> {
    return this.http.get<ApiResponse<any>>(
      `${API_BASE}/dashboard`,
      { withCredentials: true }
    );
  }

  /** Admin users (requires ROLE_ADMIN + HttpOnly JWT cookie + DPoP proof) */
  getAdminUsers(): Observable<ApiResponse<any>> {
    return this.http.get<ApiResponse<any>>(
      `${API_BASE}/admin/users`,
      { withCredentials: true }
    );
  }
}
