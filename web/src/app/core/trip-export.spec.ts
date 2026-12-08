import type { Pin } from '@travlog/shared';
import { baseTrip, makeStop } from '../../testing/fixtures';
import { buildTripExport, tripAsText } from './trip-export';

const pin: Pin = {
  id: 'p1',
  tripId: 'trip-1',
  name: 'Cong Caphe',
  note: 'Go before 8am',
  category: 'food',
  placeId: null,
  address: null,
  location: { lat: 21.03, lng: 105.84 },
  createdBy: 'user-1',
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
};

describe('trip export', () => {
  it('lists each planned day in order, with hotels, numbers, times and notes; skips empty days', () => {
    const data = buildTripExport(
      baseTrip,
      [
        makeStop({ id: 'lunch', name: 'Bun Cha', order: 2, time: '13:00', note: 'Obama ate here' }),
        makeStop({ id: 'hotel', name: 'La Siesta', order: 0, kind: 'hotel' }),
        makeStop({ id: 'lake', name: 'Hoan Kiem Lake', order: 1, time: '09:00' }),
        makeStop({ id: 'boat', name: 'Tam Coc', date: '2026-11-09', arriveBy: 'boat' }),
        makeStop({ id: 'sapa', name: 'Sapa', date: null }),
      ],
      [pin],
    );

    expect(data.days.map((d) => d.title)).toEqual(['Day 1 · Sat 7 Nov', 'Day 3 · Mon 9 Nov']);
    expect(data.days[0]!.lines.map((l) => `${l.marker} ${l.name}`)).toEqual([
      '🛏 La Siesta',
      '1 Hoan Kiem Lake',
      '2 Bun Cha',
    ]);
    expect(data.ideas).toEqual(['Sapa']);
    expect(data.days[1]!.lines[0]!.meta).toBe('By boat');
  });

  it('writes plain text for chats', () => {
    const text = tripAsText(
      buildTripExport(
        baseTrip,
        [
          makeStop({ id: 'hotel', name: 'La Siesta', kind: 'hotel' }),
          makeStop({
            id: 'lunch',
            name: 'Bun Cha',
            order: 1,
            time: '13:00',
            note: 'Obama ate here',
          }),
        ],
        [pin],
      ),
    );
    expect(text).toContain('🇻🇳 Vietnam 2026');
    expect(text).toContain('Day 1 · Sat 7 Nov\n🛏 La Siesta\n1. 13:00 Bun Cha · Obama ate here');
    expect(text).toContain('Pins\n• Food: Cong Caphe · Go before 8am');
    expect(text.endsWith('Planned with Travlog')).toBe(true);
  });
});
