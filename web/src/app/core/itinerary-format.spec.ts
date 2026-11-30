import type { Stop } from '@travlog/shared';
import { dayChipLabel, dayTitle, stopMeta } from './itinerary-format';

const base: Stop = {
  id: 's1',
  tripId: 't',
  date: '2026-11-07',
  order: 0,
  name: 'Phu Quoc',
  placeId: null,
  address: null,
  location: { lat: 10.2, lng: 104 },
  kind: 'destination',
  arriveBy: null,
  time: null,
  flight: null,
  note: null,
  createdBy: 'u',
  createdAt: '',
  updatedAt: '',
};

describe('itinerary formatting', () => {
  it('labels days for chips and titles', () => {
    expect(dayChipLabel('2026-11-07')).toBe('7 Nov');
    expect(dayTitle('2026-11-07').replace(/\s/g, ' ')).toBe('Sat 7 Nov');
  });

  it('describes flights with number and times', () => {
    const meta = stopMeta({
      ...base,
      arriveBy: 'flight',
      flight: { number: 'VN1233', departs: '07:30', arrives: '09:40' },
    });
    expect(meta).toBe('Flight VN1233 07:30 → 09:40');
  });

  it('describes boats and cable cars, then the note; roads say nothing', () => {
    expect(stopMeta({ ...base, arriveBy: 'boat', note: 'Bring cash' })).toBe(
      'By boat · Bring cash',
    );
    expect(stopMeta({ ...base, arriveBy: 'cable' })).toBe('Cable car');
    expect(stopMeta({ ...base, arriveBy: 'road' })).toBe('');
  });
});
