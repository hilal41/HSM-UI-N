import { inject, Injectable, signal } from '@angular/core';
import { catchError, of, tap } from 'rxjs';
import { MeApiService } from '../api/me-api.service';
import { AuthSessionService } from './auth-session.service';

/** What a printed receipt shows at the top, for a hospital pharmacy or a standalone medical store. */
export interface ReceiptLetterhead {
  /** The shop or hospital name — the biggest line on the receipt. */
  title: string | null;
  /** Branch / counter name, shown under the title when there is more than one. */
  branchName: string | null;
  address: string | null;
  phone: string | null;
  /** DRAP / pharmacy licence number, which inspectors ask to see on the receipt. */
  licenseNumber: string | null;
  /** NTN / STRN, printed when the shop is registered for sales tax. */
  taxNumber: string | null;
}

/**
 * The hospital (or shop) profile that every printed document needs, fetched once per session.
 * Three screens print receipts; without this they would each fetch and cache their own copy.
 */
@Injectable({ providedIn: 'root' })
export class ReceiptLetterheadService {
  private readonly meApi = inject(MeApiService);
  private readonly session = inject(AuthSessionService);
  private readonly profile = signal<ReceiptLetterhead | null>(null);
  private loading = false;

  /** Cached letterhead, falling back to the branch name until the profile arrives. */
  letterhead(): ReceiptLetterhead {
    const branchName = this.session.activeBranch()?.name ?? null;
    const loaded = this.profile();
    if (loaded) return { ...loaded, branchName };
    return {
      title: null,
      branchName,
      address: null,
      phone: null,
      licenseNumber: null,
      taxNumber: null,
    };
  }

  /** Loads the profile once. Safe to call from every screen's ngOnInit. */
  ensureLoaded(): void {
    if (this.profile() || this.loading || !this.session.user()?.hospitalId) return;
    this.loading = true;
    this.meApi
      .getMyHospital()
      .pipe(
        tap((h) =>
          this.profile.set({
            title: h.name ?? null,
            branchName: null,
            address: h.address ?? null,
            phone: h.phone ?? null,
            licenseNumber: h.licenseNumber ?? null,
            taxNumber: h.taxNumber ?? null,
          }),
        ),
        catchError(() => of(null)),
      )
      .subscribe({ complete: () => (this.loading = false) });
  }

  /** Dropped on sign-out so the next user does not print the previous shop's header. */
  clear(): void {
    this.profile.set(null);
    this.loading = false;
  }
}
