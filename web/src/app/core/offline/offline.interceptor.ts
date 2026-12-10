import { inject } from '@angular/core';
import { HttpErrorResponse, HttpResponse, type HttpInterceptorFn } from '@angular/common/http';
import { catchError, from, map, of, switchMap, throwError } from 'rxjs';
import { OfflineService } from './offline.service';
import { OutboxService } from './outbox.service';

/**
 * Network first; a saved copy when the network fails.
 * Queued note changes are laid on top of notes lists, live or saved.
 * Runs BEFORE the auth interceptor, so it also covers "couldn't refresh the sign-in token offline".
 */
export const offlineInterceptor: HttpInterceptorFn = (req, next) => {
  const offline = inject(OfflineService);
  if (req.method !== 'GET' || !offline.isCacheable(req.url)) return next(req);
  const outbox = inject(OutboxService);
  const key = req.urlWithParams;

  return next(req).pipe(
    map((event) => {
      if (!(event instanceof HttpResponse) || !event.ok) return event;
      offline.servedLive(key);
      void offline.save(key, event.body); // the server's version, without queued changes
      if (offline.isTripList(req.url)) offline.warm(event.body);
      return event.clone({ body: outbox.overlay(req.url, event.body) });
    }),
    catchError((err: unknown) => {
      // The server answered (404, 403, 500…): that's a real answer, not "offline"
      if (err instanceof HttpErrorResponse && err.status !== 0) return throwError(() => err);
      return from(offline.read(key)).pipe(
        switchMap((saved) => {
          if (!saved) return throwError(() => err);
          offline.servedSaved(key, saved.savedAt);
          return of(
            new HttpResponse({ status: 200, body: outbox.overlay(req.url, saved.body), url: key }),
          );
        }),
      );
    }),
  );
};
