import type { LatLng, Stop } from '@travlog/shared';

/** List and map share this numbering: hotels get no number, everything else 1, 2, 3… */
export function numberStops(stops: Stop[]): Map<string, number | null> {
  const numbers = new Map<string, number | null>();
  let n = 0;
  for (const stop of stops) numbers.set(stop.id, stop.kind === 'hotel' ? null : ++n);
  return numbers;
}

export interface DayPin {
  key: string;
  /** All stops at this spot (e.g. the hotel at the start AND end of the day). */
  stopIds: string[];
  location: LatLng;
  /** The number shown, or null for a hotel. */
  label: string | null;
  hotel: boolean;
  name: string;
}

/** One pin per place, so a hotel at both ends of the day shows once (as in v1). */
export function pinsForDay(stops: Stop[]): DayPin[] {
  const numbers = numberStops(stops);
  const pins = new Map<string, DayPin>();

  for (const stop of stops) {
    const key = `${stop.location.lat.toFixed(5)},${stop.location.lng.toFixed(5)}`;
    const existing = pins.get(key);
    if (existing) {
      existing.stopIds.push(stop.id);
      continue;
    }
    const number = numbers.get(stop.id) ?? null;
    pins.set(key, {
      key,
      stopIds: [stop.id],
      location: stop.location,
      label: number === null ? null : String(number),
      hotel: stop.kind === 'hotel',
      name: stop.name,
    });
  }
  return [...pins.values()];
}
