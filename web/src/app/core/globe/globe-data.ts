import type { CountryCode, IsoDate, TripSummary } from '@travlog/shared';
import { todayIso, tripTiming } from '../dates';

/** The globe's colours: the same palette as the map (palette A). */
export const GLOBE_COLORS = {
  water: '#AAD3EA',
  land: '#F4F3EF',
  border: '#DAD7CF',
  background: '#F2F2F7',
  next: '#007AFF',
} as const;

/** iOS orange, lighter to stronger with each trip to a country: 1, 2, 3+. */
const SHADES = [
  'rgba(255, 149, 0, 0.35)',
  'rgba(255, 149, 0, 0.65)',
  'rgba(255, 149, 0, 1)',
] as const;

export function visitedShade(trips: number): string | null {
  if (trips <= 0) return null;
  return SHADES[Math.min(trips, SHADES.length) - 1]!;
}

export interface GlobeSummary {
  /** Country → how many trips there count as visited. */
  visits: Map<CountryCode, number>;
  /** The soonest trip that hasn't started yet: its country pulses blue. */
  next: { tripId: string; country: CountryCode; startDate: IsoDate } | null;
}

/**
 * Visited = trips that are over, happening now, or have no dates ("places I've been").
 * Upcoming trips don't count until they happen.
 */
export function summariseTrips(trips: TripSummary[], today: IsoDate = todayIso()): GlobeSummary {
  const visits = new Map<CountryCode, number>();
  let next: GlobeSummary['next'] = null;

  for (const trip of trips) {
    const timing = tripTiming(trip, today);
    if (timing === 'upcoming') {
      if (!next || trip.startDate! < next.startDate) {
        next = { tripId: trip.id, country: trip.destination, startDate: trip.startDate! };
      }
    } else {
      visits.set(trip.destination, (visits.get(trip.destination) ?? 0) + 1);
    }
  }
  return { visits, next };
}
