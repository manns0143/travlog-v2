import type {
  LatLng,
  PlaceInfo,
  PlaceLocation,
  PlaceSearchHit,
  PlaceSuggestion,
  RouteMode,
  RouteResult,
} from '@travlog/shared';

export interface AutocompleteInput {
  input: string;
  sessionToken: string;
  regionCode?: string;
  near?: LatLng;
}

export interface TextSearchInput {
  query: string;
  regionCode?: string;
  near?: LatLng;
}

export interface RouteInput {
  from: LatLng;
  to: LatLng;
  /** Stops in between, in order (at most 10 keeps Google's cheaper price). */
  via?: LatLng[];
  mode: RouteMode;
}

/** Everything the API needs from Google. The real one calls Google; tests use a fake. */
export interface GoogleApi {
  autocomplete(input: AutocompleteInput): Promise<PlaceSuggestion[]>;
  placeDetails(placeId: string, sessionToken?: string): Promise<PlaceLocation>;
  /** null when Google finds no route for that mode (e.g. walking across the sea). */
  computeRoute(input: RouteInput): Promise<RouteResult | null>;
  placeInfo(placeId: string): Promise<PlaceInfo>;
  /** A short-lived image link (contains no API key). */
  photoUrl(photoName: string, maxWidthPx: number): Promise<string>;
  /** Google's full search: up to 20 places, each with its position. */
  textSearch(input: TextSearchInput): Promise<PlaceSearchHit[]>;
}
