import { inject } from '@angular/core';
import { HttpErrorResponse, HttpResponse, type HttpInterceptorFn } from '@angular/common/http';
import { catchError, from, of, switchMap, throwError } from 'rxjs';
import type { Note } from '@travlog/shared';
import { apiPath } from './offline.service';
import { matchNoteItemRequest } from './outbox-ops';
import { OUTBOX_REPLAY, OutboxService } from './outbox.service';

/** Note-line changes: sent as usual, but queued when there's no network (or something is already queued). */
export const outboxInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.context.get(OUTBOX_REPLAY)) return next(req);
  const path = apiPath(req.url);
  if (path === null || !matchNoteItemRequest(req.method, path)) return next(req);

  const outbox = inject(OutboxService);
  const url = outbox.rewriteUrl(req.url);
  const fixed = url === req.url ? req : req.clone({ url });
  const match = matchNoteItemRequest(req.method, apiPath(url) ?? '');
  const op = match && outbox.toOp(match, req.body);
  if (!op) return next(fixed);

  const queue = (err: unknown) =>
    from(outbox.queue(op)).pipe(
      switchMap((note) =>
        note ? of(new HttpResponse<Note>({ status: 200, body: note, url })) : throwError(() => err),
      ),
    );

  if (outbox.mustQueue(op)) {
    return queue(new HttpErrorResponse({ status: 0, statusText: 'Offline', url }));
  }
  return next(fixed).pipe(
    catchError((err: unknown) =>
      // The server answered (403, 404…): a real answer, not "offline"
      err instanceof HttpErrorResponse && err.status !== 0 ? throwError(() => err) : queue(err),
    ),
  );
};
