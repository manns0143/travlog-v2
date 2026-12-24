import {
  ApplicationConfig,
  isDevMode,
  provideBrowserGlobalErrorListeners,
  ErrorHandler,
} from '@angular/core';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { routes } from './app.routes';
import { authInterceptor } from './core/auth/auth.interceptor';
import { provideServiceWorker } from '@angular/service-worker';
import { offlineInterceptor } from './core/offline/offline.interceptor';
import { outboxInterceptor } from './core/offline/outbox.interceptor';
import { SentryErrorHandler } from './core/sentry-error-handler';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // withComponentInputBinding: route params like :id arrive as component inputs
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(
      withFetch(),
      withInterceptors([outboxInterceptor, offlineInterceptor, authInterceptor]),
    ),
    // Keeps the app's files on the phone; only in the built app, not `npm run dev:web`
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
    { provide: ErrorHandler, useClass: SentryErrorHandler },
  ],
};
