import type { TripSummary } from '@travlog/shared';
import { summariseTrips, visitedShade } from './globe-data';

const TODAY = '2026-12-04';

function trip(
  id: string,
  destination: string,
  startDate: string | null,
  endDate: string | null,
): TripSummary {
  return {
    id,
    name: id,
    origin: 'IN',
    destination: destination as TripSummary['destination'],
    startDate,
    endDate,
    myRole: 'owner',
    memberCount: 1,
  };
}

describe('globe data', () => {
  it('counts past, current and undated trips as visited, but not upcoming ones', () => {
    const { visits } = summariseTrips(
      [
        trip('vietnam', 'VN', '2026-11-07', '2026-11-13'), // past
        trip('vietnam-again', 'VN', '2026-12-01', '2026-12-10'), // happening now
        trip('japan-ages-ago', 'JP', null, null), // "places I've been"
        trip('thailand-soon', 'TH', '2027-01-10', '2027-01-15'), // upcoming
      ],
      TODAY,
    );
    expect(Object.fromEntries(visits)).toEqual({ VN: 2, JP: 1 });
  });

  it('picks the soonest upcoming trip as next', () => {
    const { next } = summariseTrips(
      [
        trip('later', 'FR', '2027-06-01', '2027-06-10'),
        trip('sooner', 'TH', '2027-01-10', '2027-01-15'),
        trip('done', 'VN', '2026-11-07', '2026-11-13'),
      ],
      TODAY,
    );
    expect(next).toEqual({ tripId: 'sooner', country: 'TH', startDate: '2027-01-10' });
    expect(summariseTrips([trip('done', 'VN', '2026-11-07', '2026-11-13')], TODAY).next).toBeNull();
  });

  it('gets stronger orange with each trip, up to 3', () => {
    expect(visitedShade(0)).toBeNull();
    expect(visitedShade(1)).toContain('0.35');
    expect(visitedShade(2)).toContain('0.65');
    expect(visitedShade(3)).toBe(visitedShade(7));
  });
});
