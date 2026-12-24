import { HttpErrorResponse } from '@angular/common/http';

/** A short, human message for any failed API call. */
export function apiErrorMessage(err: unknown): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) return 'Can’t reach Travlog. Check your connection and try again.';
    if (err.status >= 500) {
      const ref = err.headers?.get('X-Request-Id')?.slice(0, 8);
      return `Something went wrong on our side.${ref ? ` (ref ${ref})` : ''} Please try again.`;
    }
    const body = err.error as { message?: string; issues?: { message: string }[] } | null;
    const firstIssue = body?.issues?.[0]?.message;
    if (firstIssue) return firstIssue;
    if (body?.message) return body.message;
  }
  return 'Something went wrong. Please try again.';
}

export function isNotFound(err: unknown): boolean {
  return err instanceof HttpErrorResponse && err.status === 404;
}

export function isForbidden(err: unknown): boolean {
  return err instanceof HttpErrorResponse && err.status === 403;
}
