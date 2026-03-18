import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap, firstValueFrom } from 'rxjs';
import { DpopService } from './dpop.service';
import { environment } from '../../environments/environment';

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

export interface JwtAuthResponse {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  user: UserResponse;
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

const API_BASE = environment.apiUrl;

@Injectable({ providedIn: 'root' })
export class AuthService {

  /**
   * In-memory flag indicating logged-in state.
   * The actual JWT is stored in an HttpOnly cookie by the backend and cannot be
   * accessed from JavaScript. This flag is cleared on page refresh, forcing re-login.
   */
  private _isLoggedIn = false;
  private currentUser: UserResponse | null = null;

  constructor(
    private http: HttpClient,
    private dpopService: DpopService
  ) {}

  /** True only when an in-memory logged-in flag is present. */
  get isLoggedIn(): boolean {
    return this._isLoggedIn;
  }

  /** Returns the current user info. */
  get user(): UserResponse | null {
    return this.currentUser;
  }

  /** Register a new user (public endpoint — no DPoP or token needed). */
  async register(req: SignUpRequest): Promise<ApiResponse<UserResponse>> {
    return firstValueFrom(
      this.http.post<ApiResponse<UserResponse>>(`${API_BASE}/auth/register`, req)
    );
  }

  /**
   * Login — generates a DPoP keypair, attaches a proof via the interceptor,
   * and the server sends back the JWT in an HttpOnly, Secure, SameSite=Strict cookie.
   * Frontend stores user info and sets _isLoggedIn flag.
   */
  async login(req: LoginRequest): Promise<ApiResponse<JwtAuthResponse>> {
    // Generate a fresh ECDSA P-256 keypair for this session.
    // The interceptor picks it up and attaches the DPoP proof to the request.
    await this.dpopService.generateKeyPair();

    return firstValueFrom(
      this.http.post<ApiResponse<JwtAuthResponse>>
        (`${API_BASE}/auth/login`, req, { withCredentials: true }).pipe(
        tap(response => {
          if (response.success && response.data?.user) {
            this._isLoggedIn = true;
            this.currentUser = response.data.user;
          }
        })
      )
    );
  }

  /**
   * Logout — notifies the server (which can blocklist the token),
   * then wipes the DPoP keypair and logged-in state from memory.
   */
  logout(): Observable<ApiResponse<null>> {
    return this.http.post<ApiResponse<null>>
      (`${API_BASE}/auth/logout`, {}, { withCredentials: true }).pipe(
      tap(() => this.clearSession())
    );
  }

  /** Get current user info (requires valid HttpOnly JWT cookie + DPoP proof). */
  getMe(): Observable<ApiResponse<UserResponse>> {
    return this.http.get<ApiResponse<UserResponse>>
      (`${API_BASE}/auth/me`, { withCredentials: true });
  }

  /** Wipes in-memory auth state. Called on logout or 401 reception. */
  clearSession(): void {
    this._isLoggedIn = false;
    this.currentUser = null;
    this.dpopService.clearKeyPair();
  }
}
