import type { IsoDate, TripSummary } from '@travlog/shared';
import { todayIso, tripTiming } from './dates';

/** How far ahead an upcoming trip takes over the home screen. */
export const OPEN_UPCOMING_WITHIN_DAYS = 14;

function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/**
 * The trip the app should open on, or null for the Trips page:
 * a trip happening now (the most recently started, if two overlap),
 * else the soonest trip starting within OPEN_UPCOMING_WITHIN_DAYS.
 */
export function pickOpeningTrip(
  trips: TripSummary[],
  today: IsoDate = todayIso(),
  withinDays = OPEN_UPCOMING_WITHIN_DAYS,
): TripSummary | null {
  const now = trips
    .filter((t) => tripTiming(t, today) === 'now')
    .sort((a, b) => b.startDate!.localeCompare(a.startDate!));
  if (now[0]) return now[0];

  const soon = trips
    .filter(
      (t) => tripTiming(t, today) === 'upcoming' && daysBetween(today, t.startDate!) <= withinDays,
    )
    .sort((a, b) => a.startDate!.localeCompare(b.startDate!));
  return soon[0] ?? null;
}
