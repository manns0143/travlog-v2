import { z } from 'zod';
import { MAX_TRIP_DAYS, isCountryCode, isIsoDate, tripDayCount } from '@travlog/shared';

const countryCode = z
  .string()
  .trim()
  .toUpperCase()
  .refine(isCountryCode, { message: 'Unknown country code' });

const isoDate = z.string().refine(isIsoDate, { message: 'Use a real date in YYYY-MM-DD form' });

const tripName = z.string().trim().min(1).max(80);

/** Returns what's wrong with a date range, or null if it's fine. */
export function dateRangeProblem(
  startDate: string | null | undefined,
  endDate: string | null | undefined,
): string | null {
  const start = startDate ?? null;
  const end = endDate ?? null;
  if ((start === null) !== (end === null)) return 'Give both a start and an end date, or neither';
  if (start && end) {
    const days = tripDayCount(start, end);
    if (days < 1) return 'The end date is before the start date';
    if (days > MAX_TRIP_DAYS) return `A trip can be at most ${MAX_TRIP_DAYS} days`;
  }
  return null;
}

const optionalFields = {
  name: tripName.optional(),
  origin: countryCode.optional(),
  startDate: isoDate.nullable().optional(),
  endDate: isoDate.nullable().optional(),
};

/** POST /trips */
export const createTripSchema = z
  .strictObject({ destination: countryCode, ...optionalFields })
  .superRefine((trip, ctx) => {
    const problem = dateRangeProblem(trip.startDate, trip.endDate);
    if (problem) ctx.addIssue({ code: 'custom', message: problem, path: ['endDate'] });
  });

/** PATCH /trips/:id. Date rules are checked in the service, against the merged result. */
export const updateTripSchema = z
  .strictObject({ destination: countryCode.optional(), ...optionalFields })
  .refine((body) => Object.keys(body).length > 0, { message: 'Nothing to update' });
