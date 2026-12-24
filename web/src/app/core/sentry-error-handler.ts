import { ErrorHandler, Injectable } from '@angular/core';
import * as Sentry from '@sentry/browser';

/** Angular's normal handling (console) plus a report to Sentry when it's switched on. */
@Injectable()
export class SentryErrorHandler extends ErrorHandler {
  override handleError(error: unknown): void {
    Sentry.captureException(error);
    super.handleError(error);
  }
}
