import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { PasswordModule } from 'primeng/password';
import { finalize } from 'rxjs';
import { ApplicationConfigurationApiService } from '../../../core/api/application-configuration-api.service';
import { AuthApiService } from '../../../core/api/auth-api.service';
import { APP_LOGO_URL, APP_PRODUCT_NAME } from '../../../core/brand/app-brand';

@Component({
  selector: 'app-reset-password-page',
  imports: [
    FormsModule,
    RouterLink,
    PasswordModule,
    ButtonModule,
    MessageModule,
  ],
  templateUrl: './reset-password.page.html',
  styleUrl: './reset-password.page.scss',
})
export class ResetPasswordPage {
  private readonly authApi = inject(AuthApiService);
  private readonly configApi = inject(ApplicationConfigurationApiService);

  /** Product name from public application settings (same source as the Login page). */
  appName = APP_PRODUCT_NAME;
  readonly logoUrl = APP_LOGO_URL;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  /** Set from ?token= query param; never shown in the UI. */
  private token = '';
  newPassword = '';
  confirmPassword = '';
  loading = false;
  success = false;
  errorMessage: string | null = null;
  tokenMissing = false;

  /** Mirrors the API rules (ResetPasswordRequestValidator): 8+ chars, an uppercase letter, a digit, match. */
  get requirements(): { label: string; met: boolean }[] {
    const p = this.newPassword;
    return [
      { label: '8+ characters', met: p.length >= 8 },
      { label: 'Uppercase letter', met: /[A-Z]/.test(p) },
      { label: 'Number', met: /[0-9]/.test(p) },
      { label: 'Passwords match', met: !!p && p === this.confirmPassword },
    ];
  }

  constructor() {
    this.configApi.getPublicSettings().subscribe({
      next: (settings) => (this.appName = settings?.appName?.trim() || APP_PRODUCT_NAME),
      error: () => undefined,
    });
    const q = this.route.snapshot.queryParamMap.get('token');
    if (q?.trim()) {
      this.token = q.trim();
    } else {
      this.tokenMissing = true;
      this.errorMessage = 'This reset link is invalid or incomplete. Use the link from your email, or request a new one from the sign-in page.';
    }
  }

  submit(): void {
    this.errorMessage = null;
    if (this.tokenMissing || !this.token) {
      return;
    }
    if (!this.newPassword || this.newPassword !== this.confirmPassword) {
      this.errorMessage = 'Passwords must match and cannot be empty.';
      return;
    }
    if (!this.requirements.every((r) => r.met)) {
      this.errorMessage = 'Password must be at least 8 characters and include an uppercase letter and a number.';
      return;
    }
    this.loading = true;
    this.authApi
      .resetPassword({
        token: this.token.trim(),
        newPassword: this.newPassword,
        confirmNewPassword: this.confirmPassword,
      })
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: () => {
          this.success = true;
          setTimeout(() => void this.router.navigateByUrl('/login'), 2000);
        },
        error: (err: { error?: { message?: string } }) => {
          this.errorMessage = err?.error?.message ?? 'Reset failed. The token may be invalid or expired.';
        },
      });
  }
}
