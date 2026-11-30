import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import type {
  CreateStopRequest,
  DayLines,
  IsoDate,
  ReorderStopsRequest,
  Stop,
  UpdateStopRequest,
} from '@travlog/shared';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class ItineraryService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  private stopsUrl(tripId: string): string {
    return `${this.api}/trips/${encodeURIComponent(tripId)}/stops`;
  }

  list(tripId: string): Promise<Stop[]> {
    return firstValueFrom(this.http.get<Stop[]>(this.stopsUrl(tripId)));
  }

  /** The lines to draw for one day (roads, boats, cable cars, flights). */
  lines(tripId: string, date: IsoDate): Promise<DayLines> {
    return firstValueFrom(
      this.http.get<DayLines>(`${this.api}/lines/${encodeURIComponent(tripId)}`, {
        params: { date },
      }),
    );
  }

  create(tripId: string, body: CreateStopRequest): Promise<Stop> {
    return firstValueFrom(this.http.post<Stop>(this.stopsUrl(tripId), body));
  }

  update(tripId: string, stopId: string, body: UpdateStopRequest): Promise<Stop> {
    return firstValueFrom(
      this.http.patch<Stop>(`${this.stopsUrl(tripId)}/${encodeURIComponent(stopId)}`, body),
    );
  }

  async remove(tripId: string, stopId: string): Promise<void> {
    await firstValueFrom(
      this.http.delete(`${this.stopsUrl(tripId)}/${encodeURIComponent(stopId)}`),
    );
  }

  /** Saves a new order for one day; returns the whole itinerary. */
  reorder(tripId: string, body: ReorderStopsRequest): Promise<Stop[]> {
    return firstValueFrom(this.http.put<Stop[]>(`${this.stopsUrl(tripId)}/order`, body));
  }
}
