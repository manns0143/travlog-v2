import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import type { RouteRequest, RouteResult } from '@travlog/shared';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class DirectionsService {
  private readonly http = inject(HttpClient);

  /** null = Google found no route for that way of travelling. */
  async route(body: RouteRequest): Promise<RouteResult | null> {
    try {
      return await firstValueFrom(
        this.http.post<RouteResult>(`${environment.apiUrl}/routes`, body),
      );
    } catch (err) {
      if (err instanceof HttpErrorResponse && err.status === 404) return null;
      throw err;
    }
  }
}
