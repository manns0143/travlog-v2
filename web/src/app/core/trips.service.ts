import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import type { CreateTripRequest, Trip, TripSummary, UpdateTripRequest } from '@travlog/shared';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class TripsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/trips`;

  private tripUrl(id: string): string {
    return `${this.url}/${encodeURIComponent(id)}`;
  }

  list(): Promise<TripSummary[]> {
    return firstValueFrom(this.http.get<TripSummary[]>(this.url));
  }

  get(id: string): Promise<Trip> {
    return firstValueFrom(this.http.get<Trip>(this.tripUrl(id)));
  }

  create(body: CreateTripRequest): Promise<Trip> {
    return firstValueFrom(this.http.post<Trip>(this.url, body));
  }

  update(id: string, body: UpdateTripRequest): Promise<Trip> {
    return firstValueFrom(this.http.patch<Trip>(this.tripUrl(id), body));
  }

  async remove(id: string): Promise<void> {
    await firstValueFrom(this.http.delete(this.tripUrl(id)));
  }
}
