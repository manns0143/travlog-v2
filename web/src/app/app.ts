import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  NavigationCancel,
  NavigationEnd,
  NavigationError,
  NavigationStart,
  Router,
  RouterOutlet,
} from '@angular/router';
import { filter, map } from 'rxjs';
import { ToastHost } from './components/toast/toast';
import { AppUpdateService } from './core/pwa/app-update.service';
import { InstallService } from './core/pwa/install.service';
import { PlaneSpinner } from './components/plane-spinner/plane-spinner';
import { environment } from '../environments/environment';
import { OfflineBanner } from './components/offline-banner/offline-banner';
import { OutboxService } from './core/offline/outbox.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ToastHost, PlaneSpinner, OfflineBanner],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  private readonly router = inject(Router);

  /** True while the router is working out the next page (guards, lazy loading, /me). */
  protected readonly navigating = toSignal(
    this.router.events.pipe(
      filter(
        (e) =>
          e instanceof NavigationStart ||
          e instanceof NavigationEnd ||
          e instanceof NavigationCancel ||
          e instanceof NavigationError,
      ),
      map((e) => e instanceof NavigationStart),
    ),
    { initialValue: true },
  );

  constructor() {
    // Render's free server sleeps: start waking it now, while sign-in is still being restored
    void fetch(`${environment.apiUrl}/health`).catch(() => {});
    // Start listening for the install prompt early: Chrome fires it once, soon after load
    inject(InstallService);
    inject(AppUpdateService).start();
    inject(OutboxService).start();
  }
}
