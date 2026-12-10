import type { Pin } from '@travlog/shared';
import { makeStop } from '../../testing/fixtures';
import { fold, searchTrip } from './trip-search';

const pin = (overrides: Partial<Pin> & { id: string }): Pin => ({
  tripId: 'trip-1',
  name: overrides.id,
  note: null,
  category: 'sight',
  placeId: null,
  address: null,
  location: { lat: 21.03, lng: 105.85 },
  createdBy: 'user-1',
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
  ...overrides,
});

describe('trip search', () => {
  it('ignores case and Vietnamese accents', () => {
    expect(fold('Phở Đà Nẵng')).toBe('pho da nang');
  });

  it('lists every pin (newest first) and every stop when nothing is typed', () => {
    const older = pin({ id: 'older', createdAt: '2026-11-01T00:00:00.000Z' });
    const newer = pin({ id: 'newer', createdAt: '2026-11-05T00:00:00.000Z' });
    const result = searchTrip([makeStop({ id: 's1' })], [older, newer], '  ');
    expect(result.stops.map((s) => s.id)).toEqual(['s1']);
    expect(result.pins.map((p) => p.id)).toEqual(['newer', 'older']);
  });

  it('needs every word to match, and lists stops by day with ideas last', () => {
    const stops = [
      makeStop({ id: 'idea', name: 'Hanoi night market', date: null }),
      makeStop({ id: 'later', name: 'Hanoi Opera', date: '2026-11-09' }),
      makeStop({ id: 'first', name: 'Hanoi Old Quarter', date: '2026-11-07' }),
    ];
    const pins = [
      pin({ id: 'cafe', name: 'Cong Caphe', address: 'Hanoi', category: 'food' }),
      pin({ id: 'lake', name: 'Hanoi lake', category: 'sight' }),
    ];
    expect(searchTrip(stops, pins, 'hanoi').stops.map((s) => s.id)).toEqual([
      'first',
      'later',
      'idea',
    ]);
    expect(searchTrip(stops, pins, 'hanoi food').pins.map((p) => p.id)).toEqual(['cafe']);
  });
});
