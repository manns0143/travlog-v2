import { geoCentroid, geoContains, type GeoProjection } from 'd3-geo';
import type { CountryShape } from './countries-geo.service';

/** [longitude, latitude, roll], as d3 uses for rotate(). */
export type Rotation = [number, number, number];

/** How far the globe may tip up or down, so it never ends upside down. */
const MAX_TILT = 60;

/**
 * Spinning by finger: a drag across the whole globe turns it about 180°.
 * `scale` is the globe's radius in pixels.
 */
export function dragRotation(start: Rotation, dx: number, dy: number, scale: number): Rotation {
  const degreesPerPixel = 90 / scale;
  const tilt = Math.max(-MAX_TILT, Math.min(MAX_TILT, start[1] - dy * degreesPerPixel));
  return [start[0] + dx * degreesPerPixel, tilt, 0];
}

/** The rotation that puts a country in the middle, tilted at most MAX_TILT. */
export function focusRotation(shape: CountryShape): Rotation {
  const [lng, lat] = geoCentroid(shape);
  return [-lng, Math.max(-MAX_TILT, Math.min(MAX_TILT, -lat)), 0];
}

/** The country under a point on screen, or null (water, untagged, or off the globe). */
export function countryAt(
  projection: GeoProjection,
  shapes: CountryShape[],
  x: number,
  y: number,
): string | null {
  const point = projection.invert?.([x, y]);
  if (!point || Number.isNaN(point[0]) || Number.isNaN(point[1])) return null;
  // invert() also answers for the hidden back of the globe: make sure the point faces us
  const back = projection([point[0], point[1]]);
  if (!back || Math.hypot(back[0] - x, back[1] - y) > 1) return null;
  const hit = shapes.find((shape) => shape.id && geoContains(shape, point));
  return hit?.id ?? null;
}
