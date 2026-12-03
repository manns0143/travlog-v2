import type { LatLng, RouteMode } from '@travlog/shared';

/** "<1 min", "25 min", "1 h 5 min" */
export function formatDuration(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 1) return '<1 min';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

/** "850 m", "2.1 km", "12 km" (as v1) */
export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters / 10) * 10} m`;
  return `${(meters / 1000).toFixed(meters < 10_000 ? 1 : 0)} km`;
}

/** Opens directions in Google Maps (the app on phones). */
export function mapsDirectionsUrl(from: LatLng, to: LatLng, mode: RouteMode): string {
  const travelmode = mode === 'walk' ? 'walking' : 'driving';
  return (
    'https://www.google.com/maps/dir/?api=1' +
    `&origin=${from.lat},${from.lng}&destination=${to.lat},${to.lng}&travelmode=${travelmode}`
  );
}
