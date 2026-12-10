import { describe, expect, it, vi } from 'vitest';
import { GoogleError, createGoogleApi } from '../src/google/google-http.ts';

function fakeFetch(status: number, body: unknown) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status }));
}

const asFetch = (fn: unknown) => fn as typeof fetch;

/** The URL, headers and JSON body of the n-th fetch call. */
function sent(fetchFn: ReturnType<typeof vi.fn>, n = 0) {
  const [url, init] = fetchFn.mock.calls[n] as [string, RequestInit];
  return {
    url,
    headers: init.headers as Record<string, string>,
    body: init.body ? JSON.parse(init.body as string) : undefined,
  };
}

describe('createGoogleApi', () => {
  it('searches with our key and a field mask, and simplifies the reply', async () => {
    const fetchFn = fakeFetch(200, {
      suggestions: [
        {
          placePrediction: {
            placeId: 'ChIJ_hoan_kiem_1',
            structuredFormat: {
              mainText: { text: 'Hoan Kiem Lake' },
              secondaryText: { text: 'Hanoi' },
            },
            types: ['tourist_attraction'],
          },
        },
        { queryPrediction: { text: { text: 'hoan kiem restaurants' } } }, // ignored
      ],
    });
    const google = createGoogleApi('server-key', asFetch(fetchFn));

    const result = await google.autocomplete({
      input: 'hoan',
      sessionToken: 'session-1234',
      regionCode: 'VN',
    });

    expect(result).toEqual([
      {
        placeId: 'ChIJ_hoan_kiem_1',
        name: 'Hoan Kiem Lake',
        secondary: 'Hanoi',
        types: ['tourist_attraction'],
      },
    ]);
    const call = sent(fetchFn);
    expect(call.url).toBe('https://places.googleapis.com/v1/places:autocomplete');
    expect(call.headers['X-Goog-Api-Key']).toBe('server-key');
    expect(call.headers['X-Goog-FieldMask']).toContain('placePrediction.placeId');
    expect(call.body).toMatchObject({ input: 'hoan', includedRegionCodes: ['vn'] });
  });

  it('looks up a place with only the cheap fields', async () => {
    const fetchFn = fakeFetch(200, {
      id: 'ChIJ_hoan_kiem_1',
      formattedAddress: 'Hoan Kiem, Hanoi',
      location: { latitude: 21.0287, longitude: 105.8524 },
    });
    const google = createGoogleApi('server-key', asFetch(fetchFn));

    expect(await google.placeDetails('ChIJ_hoan_kiem_1', 'session-1234')).toEqual({
      placeId: 'ChIJ_hoan_kiem_1',
      address: 'Hoan Kiem, Hanoi',
      location: { lat: 21.0287, lng: 105.8524 },
      types: [],
    });
    const call = sent(fetchFn);
    expect(call.url).toBe(
      'https://places.googleapis.com/v1/places/ChIJ_hoan_kiem_1?sessionToken=session-1234',
    );
    expect(call.headers['X-Goog-FieldMask']).toBe('id,formattedAddress,location,types');
  });

  it('turns Google errors and network failures into GoogleError', async () => {
    const refused = createGoogleApi('k', asFetch(fakeFetch(403, { error: 'denied' })));
    await expect(refused.placeDetails('ChIJ_hoan_kiem_1')).rejects.toBeInstanceOf(GoogleError);
    await expect(refused.placeDetails('ChIJ_hoan_kiem_1')).rejects.toMatchObject({ status: 403 });

    const offline = createGoogleApi(
      'k',
      asFetch(
        vi.fn(async () => {
          throw new TypeError('fetch failed');
        }),
      ),
    );
    await expect(
      offline.autocomplete({ input: 'a', sessionToken: 'session-1234' }),
    ).rejects.toMatchObject({ status: 0 });
  });

  it('asks for the right kind of route, and reads the reply', async () => {
    const fetchFn = fakeFetch(200, {
      routes: [{ distanceMeters: 2100, duration: '1700s', polyline: { encodedPolyline: 'abc' } }],
    });
    const google = createGoogleApi('k', asFetch(fetchFn));
    const from = { lat: 21.0287, lng: 105.8524 };
    const to = { lat: 21.0293, lng: 105.8355 };

    expect(await google.computeRoute({ from, to, mode: 'motorbike' })).toEqual({
      mode: 'motorbike',
      distanceMeters: 2100,
      durationSeconds: 1700,
      polyline: 'abc',
    });
    const call = sent(fetchFn);
    expect(call.url).toBe('https://routes.googleapis.com/directions/v2:computeRoutes');
    expect(call.body).toMatchObject({
      travelMode: 'TWO_WHEELER',
      routingPreference: 'TRAFFIC_AWARE',
      origin: { location: { latLng: { latitude: 21.0287, longitude: 105.8524 } } },
    });

    const walking = createGoogleApi('k', asFetch(fakeFetch(200, {})));
    expect(await walking.computeRoute({ from, to, mode: 'walk' })).toBeNull(); // no route found
  });

  it('simplifies reviews, hours and photos, keeping the credits Google requires', async () => {
    const google = createGoogleApi(
      'k',
      asFetch(
        fakeFetch(200, {
          id: 'ChIJ_hoan_kiem_1',
          rating: 4.6,
          userRatingCount: 1234,
          currentOpeningHours: { openNow: true },
          regularOpeningHours: { weekdayDescriptions: ['Monday: Open 24 hours'] },
          reviews: [
            {
              rating: 5,
              text: { text: 'Lovely at night' },
              relativePublishTimeDescription: '2 weeks ago',
              authorAttribution: { displayName: 'Lan', uri: 'https://maps.google.com/lan' },
            },
          ],
          photos: [
            {
              name: 'places/ChIJ_hoan_kiem_1/photos/AUc7tX_photo_1',
              widthPx: 4000,
              heightPx: 3000,
              authorAttributions: [{ displayName: 'Minh', uri: 'https://maps.google.com/minh' }],
            },
          ],
        }),
      ),
    );

    const info = await google.placeInfo('ChIJ_hoan_kiem_1');
    expect(info).toMatchObject({ rating: 4.6, ratingCount: 1234, openNow: true });
    expect(info.reviews[0]).toMatchObject({ author: 'Lan', text: 'Lovely at night' });
    expect(info.photos[0]?.attributions).toEqual([
      { name: 'Minh', uri: 'https://maps.google.com/minh' },
    ]);
  });

  it('gets a photo link (not the image) so no key reaches the browser', async () => {
    const fetchFn = fakeFetch(200, { photoUri: 'https://lh3.googleusercontent.com/photo-1' });
    const google = createGoogleApi('k', asFetch(fetchFn));

    expect(await google.photoUrl('places/ChIJ_hoan_kiem_1/photos/AUc7tX_photo_1', 800)).toBe(
      'https://lh3.googleusercontent.com/photo-1',
    );
    expect(sent(fetchFn).url).toBe(
      'https://places.googleapis.com/v1/places/ChIJ_hoan_kiem_1/photos/AUc7tX_photo_1/media?maxWidthPx=800&skipHttpRedirect=true',
    );
  });
});

describe('createGoogleApi · full search', () => {
  it('asks for up to 20 places with Pro fields only, and simplifies the reply', async () => {
    const fetchFn = fakeFetch(200, {
      places: [
        {
          id: 'ChIJ_banh_mi_25',
          displayName: { text: 'Banh Mi 25' },
          formattedAddress: '25 Hang Ca, Hanoi',
          location: { latitude: 21.03, longitude: 105.85 },
          types: ['restaurant'],
        },
        { id: 'ChIJ_no_location' }, // ignored: no position
      ],
    });
    const google = createGoogleApi('server-key', asFetch(fetchFn));

    const hits = await google.textSearch({
      query: 'banh mi, Vietnam',
      regionCode: 'VN',
      near: { lat: 21, lng: 105.8 },
    });

    expect(hits).toEqual([
      {
        placeId: 'ChIJ_banh_mi_25',
        name: 'Banh Mi 25',
        address: '25 Hang Ca, Hanoi',
        location: { lat: 21.03, lng: 105.85 },
        types: ['restaurant'],
      },
    ]);
    const { url, headers, body } = sent(fetchFn);
    expect(url).toBe('https://places.googleapis.com/v1/places:searchText');
    expect(headers['X-Goog-FieldMask']).toBe(
      'places.id,places.displayName,places.formattedAddress,places.location,places.types',
    );
    expect(body).toMatchObject({ textQuery: 'banh mi, Vietnam', pageSize: 20, regionCode: 'VN' });
  });
});
