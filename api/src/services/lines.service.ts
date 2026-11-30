import { createHash } from 'node:crypto';
import type { DayLines, LatLng, LegMode, LineSegment } from '@travlog/shared';
import { HttpError } from '../errors.ts';
import type { GoogleApi } from '../google/google-api.ts';
import { GoogleError } from '../google/google-http.ts';
import { segmentsForDay } from '../itinerary/segments.ts';
import { logger } from '../logger.ts';
import type { TripRecord } from '../models/trip.model.ts';
import type { UserRecord } from '../models/user.model.ts';
import { findRouteLine, saveRouteLine } from '../repositories/route-line.repository.ts';
import { listStops } from '../repositories/stop.repository.ts';
import { consume } from './usage.service.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Google allows keeping route coordinates for at most 30 days. */
const KEEP_LINE_MS = 30 * DAY_MS;
/** If Google can't route something, don't ask again (and spend allowance) for a day. */
const KEEP_FAILURE_MS = DAY_MS;

/** Same points (to ~1 m) = same key, so everyone on the trip shares one cached line. */
export function lineKey(points: LatLng[]): string {
  const text = points.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join('|');
  return createHash('sha256').update(text).digest('hex');
}

interface Budget {
  /** Set once a limit is hit, so the rest of the day's roads don't even try. */
  limited: boolean;
}

async function roadLine(
  points: LatLng[],
  me: UserRecord,
  google: GoogleApi | undefined,
  budget: Budget,
): Promise<string | null> {
  const key = lineKey(points);
  const cached = await findRouteLine(key);
  if (cached) return cached.polyline;
  if (!google || budget.limited) return null;

  try {
    await consume(me._id.toString(), 'route');
  } catch (err) {
    if (err instanceof HttpError && err.status === 429) {
      budget.limited = true;
      return null; // drawn as a dashed straight line instead
    }
    throw err;
  }

  try {
    const route = await google.computeRoute({
      from: points[0]!,
      to: points[points.length - 1]!,
      via: points.slice(1, -1),
      mode: 'drive',
    });
    const polyline = route?.polyline ?? null;
    await saveRouteLine(
      key,
      polyline,
      new Date(Date.now() + (polyline ? KEEP_LINE_MS : KEEP_FAILURE_MS)),
    );
    return polyline;
  } catch (err) {
    if (!(err instanceof GoogleError)) throw err;
    logger.warn({ err }, 'road line failed');
    await saveRouteLine(key, null, new Date(Date.now() + KEEP_FAILURE_MS));
    return null;
  }
}

/** Everything needed to draw one day of a trip on the map. */
export async function dayLines(
  trip: TripRecord,
  date: string,
  me: UserRecord,
  google: GoogleApi | undefined,
): Promise<DayLines> {
  const stops = (await listStops(trip._id)).filter((s) => s.date === date);
  const segments = segmentsForDay(
    stops.map((s) => ({
      location: { lat: s.location.coordinates[1], lng: s.location.coordinates[0] },
      arriveBy: s.arriveBy as LegMode | null,
    })),
  );

  const budget: Budget = { limited: false };
  const filled: LineSegment[] = await Promise.all(
    segments.map(async (segment) =>
      segment.type === 'road'
        ? { ...segment, polyline: await roadLine(segment.points, me, google, budget) }
        : segment,
    ),
  );
  return { date, segments: filled };
}
