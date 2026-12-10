import { vi } from 'vitest';
import type { GoogleApi } from '../../src/google/google-api.ts';

/** A fake Google. Methods a test doesn't provide throw if called. */
export function fakeGoogle(overrides: Partial<GoogleApi> = {}): GoogleApi {
  const notUsed = () => {
    throw new Error('this Google method is not used in this test');
  };
  return {
    autocomplete: vi.fn(notUsed),
    placeDetails: vi.fn(notUsed),
    computeRoute: vi.fn(notUsed),
    placeInfo: vi.fn(notUsed),
    photoUrl: vi.fn(notUsed),
    textSearch: vi.fn(notUsed),
    ...overrides,
  };
}
