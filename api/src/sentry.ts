import * as Sentry from '@sentry/node';

let enabled = false;

/** Errors only: no tracing, no personal data. Off when no DSN (local, tests). */
export function initSentry(dsn: string | undefined, release: string): void {
  if (!dsn) return;
  Sentry.init({
    dsn,
    release,
    environment: 'production',
    dataCollection: { userInfo: false, cookies: false, httpBodies: [] },
    tracesSampleRate: 0,
  });
  enabled = true;
}

/** Sends an unexpected error, tagged with the request id from the logs. */
export function reportError(err: unknown, requestId?: string): void {
  if (!enabled) return;
  Sentry.withScope((scope) => {
    if (requestId) scope.setTag('request_id', requestId);
    Sentry.captureException(err);
  });
}
