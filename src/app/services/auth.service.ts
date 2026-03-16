import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap, firstValueFrom } from 'rxjs';
import { DpopService } from './dpop.service';

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  statusCode: number;
  timestamp: number;
}

export interface UserResponse {
  id: number;
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  phoneNumber: string | null;
  address: string | null;
  enabled: boolean;
  roles: string[];
  createdAt: string;
  updatedAt: string;
  lastLogin: string;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface SignUpRequest {
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  password: string;
  confirmPassword: string;
}

const API_BASE = 'http://localhost:8081/api';

@Injectable({ providedIn: 'root' })
export class AuthService {

  private currentUser: UserResponse | null = null;
  private _isLoggedIn = false;
  private csrfFetched = false;

  constructor(
    private http: HttpClient,
    private dpopService: DpopService
  ) {}

  get isLoggedIn(): boolean {
    return this._isLoggedIn;
  }

  get user(): UserResponse | null {
    return this.currentUser;
  }

  /**
   * Fetches the CSRF token by making a GET request to /health.
   * Spring's CookieCsrfTokenRepository sets the XSRF-TOKEN cookie on first response.
   * Must be called before any POST/PUT/DELETE request.
   */
  async ensureCsrfToken(): Promise<void> {
    if (this.csrfFetched) return;
    try {
      await firstValueFrom(
        this.http.get(`${API_BASE}/health`, { withCredentials: true })
      );
      this.csrfFetched = true;
    } catch {
      console.warn('Failed to fetch CSRF token from /health');
    }
  }

  /** Register a new user (public endpoint — no DPoP needed) */
  async register(req: SignUpRequest): Promise<ApiResponse<UserResponse>> {
    // Fetch CSRF token first
    await this.ensureCsrfToken();
    return firstValueFrom(
      this.http.post<ApiResponse<UserResponse>>(
        `${API_BASE}/auth/register`, req,
        { withCredentials: true }
      )
    );
  }

  /**
   * Login — generates a DPoP keypair, creates a proof, and sends it.
   * The DPoP proof is attached via the HTTP interceptor automatically,
   * but for login we need to ensure the keypair exists BEFORE the request.
   */
  async login(req: LoginRequest): Promise<ApiResponse<UserResponse>> {
    // Fetch CSRF token first
    await this.ensureCsrfToken();

    // Generate fresh keypair for this session
    await this.dpopService.generateKeyPair();

    const result = await firstValueFrom(
      this.http.post<ApiResponse<UserResponse>>(
        `${API_BASE}/auth/login`, req,
        { withCredentials: true }
      ).pipe(
        tap(response => {
          if (response.success) {
            this.currentUser = response.data;
            this._isLoggedIn = true;
            sessionStorage.setItem('isLoggedIn', 'true');
            sessionStorage.setItem('user', JSON.stringify(response.data));
          }
        })
      )
    );

    return result;
  }

  /** Logout — clears session and DPoP keys */
  logout(): Observable<ApiResponse<null>> {
    return this.http.post<ApiResponse<null>>(
      `${API_BASE}/auth/logout`, {},
      { withCredentials: true }
    ).pipe(
      tap(() => {
        this.clearSession();
      })
    );
  }

  /** Get current user info */
  getMe(): Observable<ApiResponse<UserResponse>> {
    return this.http.get<ApiResponse<UserResponse>>(
      `${API_BASE}/auth/me`,
      { withCredentials: true }
    );
  }

  /** Restore session from sessionStorage on app reload */
  restoreSession(): void {
    const isLoggedIn = sessionStorage.getItem('isLoggedIn');
    const userData = sessionStorage.getItem('user');
    if (isLoggedIn === 'true' && userData) {
      this._isLoggedIn = true;
      this.currentUser = JSON.parse(userData);
    }
  }

  clearSession(): void {
    this.currentUser = null;
    this._isLoggedIn = false;
    this.dpopService.clearKeyPair();
    sessionStorage.removeItem('isLoggedIn');
    sessionStorage.removeItem('user');
  }
}
