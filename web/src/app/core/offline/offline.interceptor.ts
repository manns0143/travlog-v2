import { inject } from '@angular/core';
import { HttpErrorResponse, HttpResponse, type HttpInterceptorFn } from '@angular/common/http';
import { catchError, from, of, switchMap, tap, throwError } from 'rxjs';
import { OfflineService } from './offline.service';

/**
 * Network first; a saved copy when the network fails.
 * Runs BEFORE the auth interceptor, so it also covers "couldn't refresh the sign-in token offline".
 */
export const offlineInterceptor: HttpInterceptorFn = (req, next) => {
  const offline = inject(OfflineService);
  if (req.method !== 'GET' || !offline.isCacheable(req.url)) return next(req);
  const key = req.urlWithParams;

  return next(req).pipe(
    tap((event) => {
      if (event instanceof HttpResponse && event.ok) {
        offline.servedLive(key);
        void offline.save(key, event.body);
        if (offline.isTripList(req.url)) offline.warm(event.body);
      }
    }),
    catchError((err: unknown) => {
      // The server answered (404, 403, 500…): that's a real answer, not "offline"
      if (err instanceof HttpErrorResponse && err.status !== 0) return throwError(() => err);
      return from(offline.read(key)).pipe(
        switchMap((saved) => {
          if (!saved) return throwError(() => err);
          offline.servedSaved(key, saved.savedAt);
          return of(new HttpResponse({ status: 200, body: saved.body, url: key }));
        }),
      );
    }),
  );
};
