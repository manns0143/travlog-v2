import type { AutocompleteInput, GoogleApi } from './google-api.ts';

const PLACES = 'https://places.googleapis.com/v1';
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

export function createGoogleApi(serverKey: string, fetchFn: typeof fetch = fetch): GoogleApi {
  async function call<T>(
    url: string,
    init: { method: 'GET' | 'POST'; fieldMask: string; body?: unknown },
  ): Promise<T> {
    let res: Response;
    try {
      res = await fetchFn(url, {
        method: init.method,
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': serverKey,
          // Google charges by the fields you ask for: ask only for what we use
          'X-Goog-FieldMask': init.fieldMask,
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
  };
}
