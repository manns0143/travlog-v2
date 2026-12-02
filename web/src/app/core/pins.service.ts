import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import type { CreatePinRequest, Pin, UpdatePinRequest } from '@travlog/shared';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class PinsService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  private url(tripId: string, pinId?: string): string {
    const base = `${this.api}/trips/${encodeURIComponent(tripId)}/pins`;
    return pinId ? `${base}/${encodeURIComponent(pinId)}` : base;
  }

  list(tripId: string): Promise<Pin[]> {
    return firstValueFrom(this.http.get<Pin[]>(this.url(tripId)));
  }

  create(tripId: string, body: CreatePinRequest): Promise<Pin> {
    return firstValueFrom(this.http.post<Pin>(this.url(tripId), body));
  }

  update(tripId: string, pinId: string, body: UpdatePinRequest): Promise<Pin> {
    return firstValueFrom(this.http.patch<Pin>(this.url(tripId, pinId), body));
  }

  async remove(tripId: string, pinId: string): Promise<void> {
    await firstValueFrom(this.http.delete(this.url(tripId, pinId)));
  }

  /** Undo a delete (works for an hour). */
  restore(tripId: string, pinId: string): Promise<Pin> {
    return firstValueFrom(this.http.post<Pin>(`${this.url(tripId, pinId)}/restore`, {}));
  }
}
