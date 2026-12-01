import type { Stop } from '@travlog/shared';
import { stopChanges, type StopForm } from './stop-changes';

const stop: Stop = {
  id: 's1',
  tripId: 't',
  date: '2026-11-09',
  order: 0,
  name: 'Tam Coc',
  placeId: null,
  address: null,
  location: { lat: 20.2, lng: 105.9 },
  kind: 'destination',
  arriveBy: 'boat',
  time: '08:00',
  flight: null,
  note: null,
  createdBy: 'u',
  createdAt: '',
  updatedAt: '',
};

const unchanged: StopForm = {
  name: 'Tam Coc',
  kind: 'destination',
  date: '2026-11-09',
  arriveBy: 'boat',
  time: '08:00',
  note: '',
  flight: { number: '', departs: '', arrives: '' },
};

describe('stopChanges', () => {
  it('sends nothing when nothing changed', () => {
    expect(stopChanges(stop, unchanged)).toEqual({});
  });

  it('sends only the changed fields, trimmed', () => {
    expect(
      stopChanges(stop, {
        ...unchanged,
        name: '  Tam Coc boats ',
        date: '2026-11-10',
        note: ' Cash only ',
      }),
    ).toEqual({ name: 'Tam Coc boats', date: '2026-11-10', note: 'Cash only' });
  });

  it('includes flight details when it becomes a flight', () => {
    expect(
      stopChanges(stop, {
        ...unchanged,
        arriveBy: 'flight',
        flight: { number: 'VN1233', departs: '07:30', arrives: '' },
      }),
    ).toEqual({
      arriveBy: 'flight',
      flight: { number: 'VN1233', departs: '07:30', arrives: null },
    });
  });

  it('stores "Road" as null, and clears the time when emptied', () => {
    expect(stopChanges(stop, { ...unchanged, arriveBy: 'road', time: '' })).toEqual({
      arriveBy: null,
      time: null,
    });
  });
});
