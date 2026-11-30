import type { Stop } from '@travlog/shared';
import { numberStops, pinsForDay } from './day-pins';

function stop(id: string, kind: Stop['kind'], lat: number): Stop {
  return {
    id,
    tripId: 't',
    date: '2026-11-07',
    order: 0,
    name: id,
    placeId: null,
    address: null,
    location: { lat, lng: 105 },
    kind,
    arriveBy: null,
    time: null,
    flight: null,
    note: null,
    createdBy: 'u',
    createdAt: '',
    updatedAt: '',
  };
}

describe('day pins', () => {
  it('numbers stops 1, 2, 3 but leaves hotels unnumbered', () => {
    const numbers = numberStops([
      stop('hotel', 'hotel', 21),
      stop('lake', 'destination', 21.1),
      stop('pho', 'food', 21.2),
    ]);
    expect([...numbers.values()]).toEqual([null, 1, 2]);
  });

  it('shows a hotel at both ends of the day as one pin', () => {
    const pins = pinsForDay([
      stop('hotel-am', 'hotel', 21),
      stop('lake', 'destination', 21.1),
      stop('hotel-pm', 'hotel', 21),
    ]);
    expect(pins).toHaveLength(2);
    expect(pins[0]).toMatchObject({ hotel: true, label: null, stopIds: ['hotel-am', 'hotel-pm'] });
    expect(pins[1]).toMatchObject({ hotel: false, label: '1' });
  });

  it('gives an empty day no pins', () => {
    expect(pinsForDay([])).toEqual([]);
  });
});
