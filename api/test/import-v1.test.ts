import { describe, expect, it } from 'vitest';
import { convertV1, type V1Export } from '../src/import/v1-convert.ts';

const v1: V1Export = {
  trip: {
    days: {
      // keyed like a Firebase export, and out of order on purpose
      '1': {
        date: '2026-11-09',
        stops: {
          a: { order: 1, kind: 'hotel', name: 'Luxeden', lat: 21.03, lng: 105.79, leg: 'none' },
          b: {
            order: 3,
            kind: 'flight',
            name: 'Hanoi → Phu Quoc',
            flight: { from: 'HAN', to: 'PQC', dep: '12:25', arr: '14:30' },
          },
          c: {
            order: 4,
            kind: 'airport',
            name: 'Phu Quoc Airport',
            lat: 10.17,
            lng: 103.99,
            leg: 'flight',
            time: '14:30',
          },
          d: { order: 5, kind: 'stop', name: 'Sunset Town', lat: 10.03, lng: 104.01, leg: 'cable' },
        },
      },
      '0': {
        date: '2026-11-07',
        stops: [
          {
            order: 1,
            kind: 'stop',
            name: 'Hoan Kiem Lake',
            lat: 21.03,
            lng: 105.85,
            leg: 'road',
            time: '13:15',
            note: 'Walk round',
          },
          {
            order: 2,
            kind: 'flight',
            name: 'Hanoi → Ahmedabad',
            flight: { from: 'HAN', to: 'AMD', dep: '19:00', arr: '23:10' },
          },
        ],
      },
    },
  },
  pins: {
    p2: { name: 'Cong Caphe', cat: 'food', lat: 21.03, lng: 105.84, byName: 'Riya', at: 2 },
    p1: { name: 'Night market', cat: 'shop', lat: 10.2, lng: 103.96, note: 'Fridays', at: 1 },
  },
  notes: {
    n1: {
      title: 'Packing',
      items: { i2: { text: 'Charger', at: 2 }, i1: { text: 'Passport', done: true, at: 1 } },
    },
  },
};

describe('importing v1', () => {
  it('turns flights into how you arrive at the next stop, and keeps a final flight as a note', () => {
    const plan = convertV1(v1);
    expect(plan.startDate).toBe('2026-11-07');
    expect(plan.endDate).toBe('2026-11-09');
    expect(plan.stops.map((s) => s.name)).toEqual([
      'Hoan Kiem Lake',
      'Luxeden',
      'Phu Quoc Airport',
      'Sunset Town',
    ]);

    const [lake, hotel, airport, sunset] = plan.stops;
    expect(lake!.note).toBe('Walk round · Then flight HAN → AMD 19:00 → 23:10');
    expect(hotel).toMatchObject({ kind: 'hotel', arriveBy: null });
    expect(airport).toMatchObject({
      kind: 'destination',
      arriveBy: 'flight',
      time: '12:25',
      flight: { number: null, departs: '12:25', arrives: '14:30' },
      note: 'HAN → PQC',
    });
    expect(sunset).toMatchObject({ arriveBy: 'cable' });
  });

  it('keeps pins with who added them, and checklists with their ticks, in the order they were made', () => {
    const plan = convertV1(v1);
    expect(plan.pins.map((p) => [p.name, p.category, p.note])).toEqual([
      ['Night market', 'shop', 'Fridays'],
      ['Cong Caphe', 'food', 'Added by Riya'],
    ]);
    expect(plan.notes).toEqual([
      {
        title: 'Packing',
        items: [
          { text: 'Passport', done: true },
          { text: 'Charger', done: false },
        ],
      },
    ]);
  });
});
