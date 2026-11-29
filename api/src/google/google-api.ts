import type { LatLng, PlaceLocation, PlaceSuggestion } from '@travlog/shared';

export interface AutocompleteInput {
  input: string;
  sessionToken: string;
  regionCode?: string;
  near?: LatLng;
}

/** Everything the API needs from Google. The real one calls Google; tests use a fake. */
export interface GoogleApi {
  autocomplete(input: AutocompleteInput): Promise<PlaceSuggestion[]>;
  placeDetails(placeId: string, sessionToken?: string): Promise<PlaceLocation>;
}
