import { guessKind } from './place-kind';

describe('guessKind', () => {
  it('recognises hotels, food and shops from Google’s types', () => {
    expect(guessKind(['lodging', 'point_of_interest'])).toBe('hotel');
    expect(guessKind(['vietnamese_restaurant', 'food'])).toBe('food');
    expect(guessKind(['cafe'])).toBe('food');
    expect(guessKind(['market', 'point_of_interest'])).toBe('shop');
  });

  it('treats everything else as a sight', () => {
    expect(guessKind(['tourist_attraction', 'park'])).toBe('destination');
    expect(guessKind([])).toBe('destination');
  });
});
