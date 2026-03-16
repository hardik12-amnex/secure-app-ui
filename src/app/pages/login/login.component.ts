import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css'
})
export class LoginComponent {
  username = '';
  password = '';
  loading = false;
  error = '';
  success = '';

  constructor(
    private authService: AuthService,
    private router: Router
  ) {
    // If already logged in, redirect
    if (this.authService.isLoggedIn) {
      this.router.navigate(['/dashboard']);
    }
  }

  async onLogin(): Promise<void> {
    this.error = '';
    this.success = '';

    if (!this.username || !this.password) {
      this.error = 'Please enter username and password.';
      return;
    }

    this.loading = true;

    try {
      const response = await this.authService.login({
        username: this.username,
        password: this.password
      });

      if (response.success) {
        this.success = response.message;
        setTimeout(() => this.router.navigate(['/dashboard']), 500);
      } else {
        this.error = response.message || 'Login failed.';
      }
    } catch (err: any) {
      this.error = err?.error?.message || err?.message || 'Login failed. Please try again.';
    } finally {
      this.loading = false;
    }
  }
}
