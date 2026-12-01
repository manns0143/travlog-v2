import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import type { AutocompleteRequest, PlaceLocation, PlaceSuggestion } from '@travlog/shared';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class PlacesService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  autocomplete(body: AutocompleteRequest): Promise<PlaceSuggestion[]> {
    return firstValueFrom(
      this.http.post<PlaceSuggestion[]>(`${this.api}/places/autocomplete`, body),
    );
  }

  /** Exact position of a picked suggestion. Passing the session ends that search session. */
  details(placeId: string, sessionToken: string): Promise<PlaceLocation> {
    return firstValueFrom(
      this.http.get<PlaceLocation>(`${this.api}/places/${encodeURIComponent(placeId)}`, {
        params: { session: sessionToken },
      }),
    );
  }
}
