import type { LatLng, PlaceInfo, PlaceSearchHit, RouteMode } from '@travlog/shared';
import type { AutocompleteInput, GoogleApi, RouteInput, TextSearchInput } from './google-api.ts';

const PLACES = 'https://places.googleapis.com/v1';
const ROUTES = 'https://routes.googleapis.com/directions/v2:computeRoutes';
const TIMEOUT_MS = 8_000;

/** Any failure talking to Google. The message is for our logs only, never for users. */
export class GoogleError extends Error {
  /** HTTP status from Google, or 0 if we never got a reply (timeout, network). */
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/* ---------- Google's reply shapes (only the parts we read) ---------- */

interface AutocompleteResponse {
  suggestions?: {
    placePrediction?: {
      placeId?: string;
      structuredFormat?: { mainText?: { text?: string }; secondaryText?: { text?: string } };
      types?: string[];
    };
  }[];
}

interface PlaceResponse {
  id?: string;
  formattedAddress?: string;
  location?: { latitude: number; longitude: number };
  types?: string[];
}

interface RoutesResponse {
  routes?: {
    distanceMeters?: number;
    duration?: string; // "1234s"
    polyline?: { encodedPolyline?: string };
  }[];
}

interface PlaceInfoResponse {
  id?: string;
  rating?: number;
  userRatingCount?: number;
  currentOpeningHours?: { openNow?: boolean };
  regularOpeningHours?: { weekdayDescriptions?: string[] };
  reviews?: {
    rating?: number;
    text?: { text?: string };
    relativePublishTimeDescription?: string;
    authorAttribution?: { displayName?: string; uri?: string; photoUri?: string };
  }[];
  photos?: {
    name?: string;
    widthPx?: number;
    heightPx?: number;
    authorAttributions?: { displayName?: string; uri?: string }[];
  }[];
  googleMapsUri?: string;
}

interface PhotoResponse {
  photoUri?: string;
}

interface TextSearchResponse {
  places?: {
    id?: string;
    displayName?: { text?: string };
    formattedAddress?: string;
    location?: { latitude: number; longitude: number };
    types?: string[];
  }[];
}

/* ---------- Helpers ---------- */

const GOOGLE_MODE: Record<RouteMode, { travelMode: string; routingPreference?: string }> = {
  walk: { travelMode: 'WALK' },
  drive: { travelMode: 'DRIVE', routingPreference: 'TRAFFIC_UNAWARE' },
  driveTraffic: { travelMode: 'DRIVE', routingPreference: 'TRAFFIC_AWARE' },
  motorbike: { travelMode: 'TWO_WHEELER', routingPreference: 'TRAFFIC_AWARE' },
};

const waypoint = (point: LatLng) => ({
  location: { latLng: { latitude: point.lat, longitude: point.lng } },
});

export function createGoogleApi(serverKey: string, fetchFn: typeof fetch = fetch): GoogleApi {
  async function call<T>(
    url: string,
    init: { method: 'GET' | 'POST'; fieldMask?: string; body?: unknown },
  ): Promise<T> {
    let res: Response;
    try {
      res = await fetchFn(url, {
        method: init.method,
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': serverKey,
          // Google charges by the fields you ask for: ask only for what we use
          ...(init.fieldMask ? { 'X-Goog-FieldMask': init.fieldMask } : {}),
        },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      throw new GoogleError(0, `Google request failed: ${(err as Error).name}`);
    }

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new GoogleError(res.status, `Google responded ${res.status}: ${text.slice(0, 300)}`);
    }
    return (await res.json()) as T;
  }

  return {
    async autocomplete({ input, sessionToken, regionCode, near }: AutocompleteInput) {
      const data = await call<AutocompleteResponse>(`${PLACES}/places:autocomplete`, {
        method: 'POST',
        fieldMask:
          'suggestions.placePrediction.placeId,' +
          'suggestions.placePrediction.structuredFormat,' +
          'suggestions.placePrediction.types',
        body: {
          input,
          sessionToken,
          languageCode: 'en',
          ...(regionCode ? { includedRegionCodes: [regionCode.toLowerCase()] } : {}),
          ...(near
            ? {
                locationBias: {
                  circle: { center: { latitude: near.lat, longitude: near.lng }, radius: 50_000 },
                },
              }
            : {}),
        },
      });

      return (data.suggestions ?? []).flatMap((s) => {
        const p = s.placePrediction;
        if (!p?.placeId) return [];
        return [
          {
            placeId: p.placeId,
            name: p.structuredFormat?.mainText?.text ?? '',
            secondary: p.structuredFormat?.secondaryText?.text ?? '',
            types: p.types ?? [],
          },
        ];
      });
    },

    async placeDetails(placeId: string, sessionToken?: string) {
      const query = sessionToken ? `?sessionToken=${encodeURIComponent(sessionToken)}` : '';
      const place = await call<PlaceResponse>(
        `${PLACES}/places/${encodeURIComponent(placeId)}${query}`,
        // Cheapest tier: position, address, type. The name comes from the suggestion.
        { method: 'GET', fieldMask: 'id,formattedAddress,location,types' },
      );
      if (!place.location) throw new GoogleError(502, 'Google returned a place without a location');

      return {
        placeId: place.id ?? placeId,
        address: place.formattedAddress ?? '',
        location: { lat: place.location.latitude, lng: place.location.longitude },
        types: place.types ?? [],
      };
    },

    async computeRoute({ from, to, via, mode }: RouteInput) {
      const data = await call<RoutesResponse>(ROUTES, {
        method: 'POST',
        fieldMask: 'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline',
        body: {
          origin: waypoint(from),
          destination: waypoint(to),
          ...(via && via.length > 0 ? { intermediates: via.map(waypoint) } : {}),
          ...GOOGLE_MODE[mode],
          polylineEncoding: 'ENCODED_POLYLINE',
        },
      });

      const route = data.routes?.[0];
      if (!route) return null;
      return {
        mode,
        distanceMeters: route.distanceMeters ?? 0,
        durationSeconds: Number.parseInt(route.duration ?? '0', 10),
        polyline: route.polyline?.encodedPolyline ?? null,
      };
    },

    async placeInfo(placeId: string): Promise<PlaceInfo> {
      const p = await call<PlaceInfoResponse>(`${PLACES}/places/${encodeURIComponent(placeId)}`, {
        method: 'GET',
        fieldMask:
          'id,rating,userRatingCount,currentOpeningHours.openNow,' +
          'regularOpeningHours.weekdayDescriptions,reviews,photos,googleMapsUri',
      });

      return {
        placeId: p.id ?? placeId,
        rating: p.rating ?? null,
        ratingCount: p.userRatingCount ?? 0,
        openNow: p.currentOpeningHours?.openNow ?? null,
        hours: p.regularOpeningHours?.weekdayDescriptions ?? [],
        reviews: (p.reviews ?? []).slice(0, 5).map((r) => ({
          author: r.authorAttribution?.displayName ?? 'Google user',
          authorUri: r.authorAttribution?.uri ?? null,
          authorPhotoUri: r.authorAttribution?.photoUri ?? null,
          rating: r.rating ?? 0,
          text: r.text?.text ?? '',
          relativeTime: r.relativePublishTimeDescription ?? '',
        })),
        photos: (p.photos ?? [])
          .filter((photo) => photo.name)
          .slice(0, 10)
          .map((photo) => ({
            name: photo.name!,
            width: photo.widthPx ?? 0,
            height: photo.heightPx ?? 0,
            attributions: (photo.authorAttributions ?? []).map((a) => ({
              name: a.displayName ?? '',
              uri: a.uri ?? null,
            })),
          })),
        googleMapsUri: p.googleMapsUri ?? null,
      };
    },

    async photoUrl(photoName: string, maxWidthPx: number) {
      // skipHttpRedirect: Google replies with a link instead of the image itself
      const data = await call<PhotoResponse>(
        `${PLACES}/${photoName}/media?maxWidthPx=${maxWidthPx}&skipHttpRedirect=true`,
        { method: 'GET' },
      );
      if (!data.photoUri) throw new GoogleError(502, 'Google returned no photo link');
      return data.photoUri;
    },

    async textSearch({ query, regionCode, near }: TextSearchInput): Promise<PlaceSearchHit[]> {
      const data = await call<TextSearchResponse>(`${PLACES}/places:searchText`, {
        method: 'POST',
        // Pro fields only (no rating, hours or phone), so it's billed as Text Search Pro
        fieldMask:
          'places.id,places.displayName,places.formattedAddress,places.location,places.types',
        body: {
          textQuery: query,
          pageSize: 20,
          languageCode: 'en',
          ...(regionCode ? { regionCode } : {}),
          ...(near
            ? {
                locationBias: {
                  circle: { center: { latitude: near.lat, longitude: near.lng }, radius: 50_000 },
                },
              }
            : {}),
        },
      });

      return (data.places ?? []).flatMap((p) => {
        if (!p.id || !p.location) return [];
        return [
          {
            placeId: p.id,
            name: p.displayName?.text ?? '',
            address: p.formattedAddress ?? '',
            location: { lat: p.location.latitude, lng: p.location.longitude },
            types: p.types ?? [],
          },
        ];
      });
    },
  };
}
