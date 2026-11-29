import { tripDayCount, type IsoDate } from '@travlog/shared';

// UTC on purpose: our dates are calendar days, so no time zone should shift them
const dayMonthYear = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

const asUtc = (date: IsoDate) => new Date(`${date}T00:00:00Z`);

/** "7–13 Nov 2026", "28 Nov – 3 Dec 2026", "28 Dec 2026 – 3 Jan 2027" */
export function formatDateRange(startDate: IsoDate, endDate: IsoDate): string {
  return startDate === endDate
    ? dayMonthYear.format(asUtc(startDate))
    : dayMonthYear.formatRange(asUtc(startDate), asUtc(endDate));
}

/** Today on this device, as 'YYYY-MM-DD'. */
export function todayIso(now = new Date()): IsoDate {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

export type TripTiming = 'now' | 'upcoming' | 'past' | 'undated';

interface Dated {
  startDate: IsoDate | null;
  endDate: IsoDate | null;
}

export function tripTiming(trip: Dated, today = todayIso()): TripTiming {
  if (!trip.startDate || !trip.endDate) return 'undated';
  if (trip.endDate < today) return 'past';
  if (trip.startDate > today) return 'upcoming';
  return 'now';
}

/** "7–13 Nov 2026 · 7 days", or "No dates". */
export function describeDates(trip: Dated): string {
  if (!trip.startDate || !trip.endDate) return 'No dates';
  const days = tripDayCount(trip.startDate, trip.endDate);
  return `${formatDateRange(trip.startDate, trip.endDate)} · ${days} ${days === 1 ? 'day' : 'days'}`;
}

const dayMonth = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });

/** "4 Dec", from an ISO timestamp, in this device's time zone. */
export function formatShortDate(isoTimestamp: string): string {
  return dayMonth.format(new Date(isoTimestamp));
}
