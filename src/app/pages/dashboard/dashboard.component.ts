import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService, UserResponse } from '../../services/auth.service';
import { DashboardService } from '../../services/dashboard.service';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css'
})
export class DashboardComponent implements OnInit {
  user: UserResponse | null = null;
  dashboardMessage = '';
  healthStatus = '';
  adminMessage = '';
  loading = true;
  error = '';
  adminError = '';
  activeTab: 'overview' | 'profile' | 'security' = 'overview';

  liveUserData: any = null;

  // API test results
  testResults: { endpoint: string; status: string; message: string; time: number }[] = [];

  constructor(
    private authService: AuthService,
    private dashboardService: DashboardService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.user = this.authService.user;
    this.loadDashboard();
    this.checkHealth();
  }

  loadDashboard(): void {
    this.loading = true;
    this.dashboardService.getDashboard().subscribe({
      next: (res) => {
        this.dashboardMessage = res.data?.message || 'Dashboard loaded';
        this.loading = false;
      },
      error: (err) => {
        this.error = err?.error?.message || 'Failed to load dashboard. Session may have expired.';
        this.loading = false;
        if (err.status === 401) {
          this.authService.clearSession();
          this.router.navigate(['/login']);
        }
      }
    });
  }

  checkHealth(): void {
    this.dashboardService.health().subscribe({
      next: (res) => {
        this.healthStatus = res.data?.status || 'Unknown';
      },
      error: () => {
        this.healthStatus = 'DOWN';
      }
    });
  }

  loadAdminUsers(): void {
    this.adminError = '';
    this.adminMessage = '';
    this.dashboardService.getAdminUsers().subscribe({
      next: (res) => {
        this.adminMessage = res.data?.message || 'Admin data loaded';
      },
      error: (err) => {
        this.adminError = err?.error?.message || 'Access denied or request failed.';
      }
    });
  }

  /** Run API endpoint tests to demonstrate DPoP + Session working */
  runApiTests(): void {
    this.testResults = [];

    // Test 1: Health (public)
    const t1 = Date.now();
    this.dashboardService.health().subscribe({
      next: () => this.testResults.push({
        endpoint: 'GET /api/health',
        status: '✅ PASS',
        message: 'Public endpoint accessible',
        time: Date.now() - t1
      }),
      error: (e) => this.testResults.push({
        endpoint: 'GET /api/health',
        status: '❌ FAIL',
        message: e?.error?.message || 'Failed',
        time: Date.now() - t1
      })
    });

    // Test 2: Get current user (auth + DPoP required)
    const t2 = Date.now();
    this.authService.getMe().subscribe({
      next: (res) => this.testResults.push({
        endpoint: 'GET /api/auth/me',
        status: '✅ PASS',
        message: `Authenticated as: ${res.data?.username}`,
        time: Date.now() - t2
      }),
      error: (e) => this.testResults.push({
        endpoint: 'GET /api/auth/me',
        status: '❌ FAIL',
        message: e?.error?.message || 'Failed',
        time: Date.now() - t2
      })
    });

    // Test 3: Dashboard (auth + DPoP required)
    const t3 = Date.now();
    this.dashboardService.getDashboard().subscribe({
      next: () => this.testResults.push({
        endpoint: 'GET /api/dashboard',
        status: '✅ PASS',
        message: 'Dashboard data fetched with DPoP',
        time: Date.now() - t3
      }),
      error: (e) => this.testResults.push({
        endpoint: 'GET /api/dashboard',
        status: '❌ FAIL',
        message: e?.error?.message || 'Failed',
        time: Date.now() - t3
      })
    });

    // Test 4: Admin users (requires ROLE_ADMIN)
    const t4 = Date.now();
    this.dashboardService.getAdminUsers().subscribe({
      next: () => this.testResults.push({
        endpoint: 'GET /api/admin/users',
        status: '✅ PASS',
        message: 'Admin endpoint accessible',
        time: Date.now() - t4
      }),
      error: (e) => this.testResults.push({
        endpoint: 'GET /api/admin/users',
        status: '⚠️ ' + (e.status === 403 ? 'EXPECTED' : 'FAIL'),
        message: e.status === 403 ? 'Correctly denied (not admin)' : (e?.error?.message || 'Failed'),
        time: Date.now() - t4
      })
    });
  }

  fetchLiveUser(): void {
    this.authService.getMe().subscribe({
      next: (res) => { this.liveUserData = res.data; },
      error: (err) => { this.liveUserData = { error: err?.error?.message || 'Failed to fetch' }; }
    });
  }

  logout(): void {
    this.authService.logout().subscribe({
      next: () => this.router.navigate(['/login']),
      error: () => {
        this.authService.clearSession();
        this.router.navigate(['/login']);
      }
    });
  }

  isAdmin(): boolean {
    return this.user?.roles?.includes('ROLE_ADMIN') || false;
  }
}
