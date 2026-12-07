import type { TripSummary } from '@travlog/shared';
import { pickOpeningTrip } from './trip-opening';

const TODAY = '2026-12-04';

function trip(id: string, startDate: string | null, endDate: string | null): TripSummary {
  return {
    id,
    name: id,
    origin: 'IN',
    destination: 'VN',
    startDate,
    endDate,
    myRole: 'owner',
    memberCount: 1,
  };
}

describe('pickOpeningTrip', () => {
  it('opens a trip that’s happening now, the most recently started if two overlap', () => {
    const picked = pickOpeningTrip(
      [
        trip('started-earlier', '2026-12-01', '2026-12-10'),
        trip('started-today', '2026-12-04', '2026-12-08'),
        trip('soon', '2026-12-06', '2026-12-09'),
      ],
      TODAY,
    );
    expect(picked?.id).toBe('started-today');
  });

  it('opens the soonest trip starting within 14 days', () => {
    const picked = pickOpeningTrip(
      [
        trip('in-12-days', '2026-12-16', '2026-12-20'),
        trip('in-3-days', '2026-12-07', '2026-12-09'),
      ],
      TODAY,
    );
    expect(picked?.id).toBe('in-3-days');
    expect(pickOpeningTrip([trip('day-14', '2026-12-18', '2026-12-20')], TODAY)?.id).toBe('day-14');
  });

  it('shows Trips when nothing is on or close', () => {
    expect(
      pickOpeningTrip(
        [
          trip('in-15-days', '2026-12-19', '2026-12-25'),
          trip('past', '2026-11-07', '2026-11-13'),
          trip('undated', null, null),
        ],
        TODAY,
      ),
    ).toBeNull();
    expect(pickOpeningTrip([], TODAY)).toBeNull();
  });
});
