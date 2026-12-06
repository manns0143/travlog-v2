import { Injectable, inject } from '@angular/core';
import { SwUpdate } from '@angular/service-worker';
import { filter } from 'rxjs';
import { ToastService } from '../toast.service';

/** Check again when the app returns after this long (phones keep apps open for days). */
const CHECK_AFTER_MS = 30 * 60_000;

/** Tells people when a new version is ready, instead of quietly running old code. */
@Injectable({ providedIn: 'root' })
export class AppUpdateService {
  private readonly updates = inject(SwUpdate);
  private readonly toast = inject(ToastService);
  private lastCheck = Date.now();

  start(): void {
    if (!this.updates.isEnabled) return; // dev server, or a browser without service workers

    this.updates.versionUpdates
      .pipe(filter((event) => event.type === 'VERSION_READY'))
      .subscribe(() => {
        this.toast.show('A new version of Travlog is ready', 60_000, {
          label: 'Reload',
          run: () => document.location.reload(),
        });
      });

    // The stored copy is broken (rare): only a reload fixes it
    this.updates.unrecoverable.subscribe(() => {
      this.toast.show('Travlog needs to reload', 60_000, {
        label: 'Reload',
        run: () => document.location.reload(),
      });
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden || Date.now() - this.lastCheck < CHECK_AFTER_MS) return;
      this.lastCheck = Date.now();
      void this.updates.checkForUpdate().catch(() => {});
    });
  }
}
