import { ErrorHandler, Injectable } from '@angular/core';
import type * as SentryNs from '@sentry/browser';
import { environment } from '../../environments/environment';

type Sentry = typeof SentryNs;
let loading: Promise<Sentry | undefined> | undefined;

/** Loads Sentry in its own file after start-up, so it never slows the first screen. */
export function startSentry(): Promise<Sentry | undefined> | undefined {
  if (!environment.sentryDsn) return undefined;
  loading ??= import('@sentry/browser')
    .then((Sentry) => {
      Sentry.init({
        dsn: environment.sentryDsn,
        dataCollection: { userInfo: false, cookies: false, httpBodies: [] },
        tracesSampleRate: 0,
      });
      return Sentry;
    })
    .catch(() => {
      loading = undefined; // offline: try again on the next error
      return undefined;
    });
  return loading;
}

/** Angular's normal handling (console) plus a report to Sentry when it's switched on. */
@Injectable()
export class SentryErrorHandler extends ErrorHandler {
  override handleError(error: unknown): void {
    super.handleError(error);
    void startSentry()?.then((Sentry) => Sentry?.captureException(error));
  }
}
