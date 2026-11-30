import type { LatLng, LegMode, LineSegment } from '@travlog/shared';

/** Google prices a route with more than 10 stops in between higher, so road runs are split at 12 points. */
export const MAX_ROAD_POINTS = 12;

export interface DayPoint {
  location: LatLng;
  /** How you get to this point from the previous one (null = by road). */
  arriveBy: LegMode | null;
}

/**
 * Turns a day's stops (in order) into lines to draw.
 * Consecutive road legs join into one road line; boat, cable car and flight legs break it.
 */
export function segmentsForDay(points: DayPoint[]): LineSegment[] {
  const segments: LineSegment[] = [];
  let run: LatLng[] = [];
  let previous: LatLng | null = null;

  const flush = () => {
    if (run.length > 1) segments.push(...splitRun(run));
    run = [];
  };

  for (const point of points) {
    if (previous) {
      const leg = point.arriveBy ?? 'road';
      if (leg === 'road') {
        if (run.length === 0) run.push(previous);
        run.push(point.location);
      } else {
        flush();
        segments.push({ type: leg, from: previous, to: point.location });
      }
    }
    previous = point.location;
  }
  flush();
  return segments;
}

function splitRun(points: LatLng[]): LineSegment[] {
  if (points.length <= MAX_ROAD_POINTS) return [{ type: 'road', points, polyline: null }];
  const parts: LineSegment[] = [];
  // Each part starts where the previous one ended, so the line stays connected
  for (let i = 0; i < points.length - 1; i += MAX_ROAD_POINTS - 1) {
    parts.push({ type: 'road', points: points.slice(i, i + MAX_ROAD_POINTS), polyline: null });
  }
  return parts;
}
