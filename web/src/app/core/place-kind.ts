import type { StopKind } from '@travlog/shared';

const HOTEL = ['lodging', 'hotel', 'hostel', 'resort_hotel', 'guest_house', 'bed_and_breakfast'];
const FOOD = ['restaurant', 'cafe', 'bar', 'bakery', 'food', 'meal_takeaway', 'coffee_shop'];
const SHOP = [
  'store',
  'shopping_mall',
  'market',
  'supermarket',
  'clothing_store',
  'department_store',
];

/** A best guess at the stop type from Google's place types. The user can always change it. */
export function guessKind(types: string[]): StopKind {
  const has = (list: string[]) =>
    types.some((t) => list.includes(t) || list.some((l) => t.endsWith(`_${l}`)));
  if (has(HOTEL)) return 'hotel';
  if (has(FOOD)) return 'food';
  if (has(SHOP)) return 'shop';
  return 'destination';
}
