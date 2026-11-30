import type { LatLng } from '@travlog/shared';

/** A gentle curved path for a flight (same curve as v1): 65 points from a to b. */
export function flightArc(a: LatLng, b: LatLng, steps = 64): LatLng[] {
  const midLat = (a.lat + b.lat) / 2;
  const midLng = (a.lng + b.lng) / 2;
  const dLat = b.lat - a.lat;
  const dLng = b.lng - a.lng;
  // Control point, pushed off to one side of the straight line
  const cLat = midLat - dLng * 0.18;
  const cLng = midLng + dLat * 0.18;

  const points: LatLng[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    points.push({
      lat: u * u * a.lat + 2 * u * t * cLat + t * t * b.lat,
      lng: u * u * a.lng + 2 * u * t * cLng + t * t * b.lng,
    });
  }
  return points;
}
