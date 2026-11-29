import { describe, expect, it, vi } from 'vitest';
import { GoogleError, createGoogleApi } from '../src/google/google-http.ts';

function fakeFetch(status: number, body: unknown) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status }));
}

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
    const google = createGoogleApi('server-key', fetchFn as unknown as typeof fetch);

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
    const google = createGoogleApi('server-key', fetchFn as unknown as typeof fetch);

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
    const refused = createGoogleApi(
      'k',
      fakeFetch(403, { error: 'denied' }) as unknown as typeof fetch,
    );
    await expect(refused.placeDetails('ChIJ_hoan_kiem_1')).rejects.toMatchObject({
      name: 'Error',
      status: 403,
    });
    await expect(refused.placeDetails('ChIJ_hoan_kiem_1')).rejects.toBeInstanceOf(GoogleError);

    const offline = createGoogleApi(
      'k',
      vi.fn(async () => {
        throw new TypeError('fetch failed');
      }) as unknown as typeof fetch,
    );
    await expect(
      offline.autocomplete({ input: 'a', sessionToken: 'session-1234' }),
    ).rejects.toMatchObject({
      status: 0,
    });
  });
});
