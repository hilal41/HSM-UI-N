import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';

/** Body class that keeps the login page on its pre–board-2 look (see "LEGACY LOGIN" in styles.css). */
const LEGACY_LOGIN_CLASS = 'hms-legacy-login';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  constructor() {
    const router = inject(Router);
    const body = inject(DOCUMENT).body;
    router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe((e) => {
        const path = e.urlAfterRedirects.split(/[?#]/)[0];
        body?.classList.toggle(LEGACY_LOGIN_CLASS, path === '/login');
      });
  }
}
