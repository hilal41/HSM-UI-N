import { computed, inject, Injectable, signal } from '@angular/core';
import { catchError, of, tap } from 'rxjs';
import { MeApiService } from '../api/me-api.service';

function normalizeCode(code: string | null | undefined): string {
  return (code ?? '').trim().toLowerCase();
}

function toCodeSet(modules: { code: string }[] | null | undefined): Set<string> {
  return new Set((modules ?? []).map((m) => normalizeCode(m.code)).filter((c) => c.length > 0));
}

/** User-scoped module access derived from role + hospital menu licensing (not legacy hospital modules). */
@Injectable({ providedIn: 'root' })
export class ModuleAccessService {
  private readonly meApi = inject(MeApiService);
  private readonly enabledCodesSignal = signal<Set<string>>(new Set());
  // A signal (not a plain boolean) so `hasLaboratory`/`hasClinical` recompute once flags
  // arrive — a computed evaluated while unloaded would otherwise cache `false` for good.
  private readonly loadedSignal = signal(false);

  readonly enabledCodes = this.enabledCodesSignal.asReadonly();

  hasModule(code: string): boolean {
    // Fail-closed: while permissions are still loading, deny access rather than
    // briefly showing/allowing modules the user may not actually be licensed for.
    if (!this.loadedSignal()) return false;
    // Codes arrive as lowercase menu codes ('laboratory'), while callers ask by
    // module name ('Laboratory'), so match case-insensitively.
    return this.enabledCodesSignal().has(normalizeCode(code));
  }

  readonly hasLaboratory = computed(() => this.hasModule('Laboratory'));
  readonly hasClinical = computed(() => this.hasModule('Clinical'));

  load(): void {
    if (this.loadedSignal()) return;
    this.meApi
      .getAllowedModules()
      .pipe(
        tap((res) => {
          this.enabledCodesSignal.set(toCodeSet(res.modules));
          this.loadedSignal.set(true);
        }),
        catchError(() => {
          this.loadedSignal.set(true);
          return of(null);
        }),
      )
      .subscribe();
  }

  refresh(modules: { code: string }[]): void {
    this.enabledCodesSignal.set(toCodeSet(modules));
    this.loadedSignal.set(true);
  }

  /** Drops the current user's flags so nothing leaks into the next sign-in or branch. */
  clear(): void {
    this.enabledCodesSignal.set(new Set());
    this.loadedSignal.set(false);
  }
}
