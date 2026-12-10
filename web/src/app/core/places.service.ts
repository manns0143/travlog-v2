import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import type {
  AutocompleteRequest,
  PhotoUrlResponse,
  PlaceInfo,
  PlaceLocation,
  PlaceSuggestion,
  PlaceSearchHit,
  PlaceSearchRequest,
} from '@travlog/shared';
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

  /** Google's full search: up to 20 places with positions. Counts against the "more results" allowance. */
  search(body: PlaceSearchRequest): Promise<PlaceSearchHit[]> {
    return firstValueFrom(this.http.post<PlaceSearchHit[]>(`${this.api}/places/search`, body));
  }

  /** Exact position of a picked suggestion. Passing the session ends that search session. */
  details(placeId: string, sessionToken: string): Promise<PlaceLocation> {
    return firstValueFrom(
      this.http.get<PlaceLocation>(`${this.api}/places/${encodeURIComponent(placeId)}`, {
        params: { session: sessionToken },
      }),
    );
  }

  /** Rating, hours, reviews and the list of photos. Counts against the daily "reviews and hours" allowance. */
  info(placeId: string): Promise<PlaceInfo> {
    return firstValueFrom(
      this.http.get<PlaceInfo>(`${this.api}/places/${encodeURIComponent(placeId)}/info`),
    );
  }

  /** A short-lived image link for one photo. Counts against the daily photo allowance. */
  async photoUrl(photoName: string, width = 800): Promise<string> {
    const res = await firstValueFrom(
      this.http.get<PhotoUrlResponse>(`${this.api}/places/photo`, {
        params: { name: photoName, w: width },
      }),
    );
    return res.url;
  }
}
