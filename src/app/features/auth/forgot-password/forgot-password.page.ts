import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { finalize } from 'rxjs';
import { ApplicationConfigurationApiService } from '../../../core/api/application-configuration-api.service';
import { AuthApiService } from '../../../core/api/auth-api.service';
import { APP_LOGO_URL, APP_PRODUCT_NAME } from '../../../core/brand/app-brand';

@Component({
  selector: 'app-forgot-password-page',
  imports: [
    FormsModule,
    RouterLink,
    InputTextModule,
    ButtonModule,
    MessageModule,
  ],
  templateUrl: './forgot-password.page.html',
  styleUrl: './forgot-password.page.scss',
})
export class ForgotPasswordPage implements OnInit {
  private readonly authApi = inject(AuthApiService);
  private readonly configApi = inject(ApplicationConfigurationApiService);

  /** Product name from public application settings (same source as the Login page). */
  appName = APP_PRODUCT_NAME;
  readonly logoUrl = APP_LOGO_URL;

  readonly isLocalDev =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  email = '';

  ngOnInit(): void {
    this.configApi.getPublicSettings().subscribe({
      next: (settings) => (this.appName = settings?.appName?.trim() || APP_PRODUCT_NAME),
      error: () => undefined,
    });
  }
  loading = false;
  infoMessage: string | null = null;
  debugToken: string | null = null;
  errorMessage: string | null = null;

  submit(): void {
    this.infoMessage = null;
    this.debugToken = null;
    this.errorMessage = null;
    const e = this.email.trim();
    if (!e) {
      this.errorMessage = 'Enter your email address.';
      return;
    }
    this.loading = true;
    this.authApi
      .forgotPassword({ email: e })
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (res) => {
          this.infoMessage = res.message;
          this.debugToken = res.debugToken ?? null;
        },
        error: () => {
          this.errorMessage = 'Request could not be completed. Try again later.';
        },
      });
  }
}
