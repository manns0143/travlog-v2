import type { Pin, Stop } from '@travlog/shared';

/** Lowercase, without accents: "Phở Đà Nẵng" → "pho da nang". */
export function fold(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
}

export interface TripSearchResult {
  stops: Stop[];
  pins: Pin[];
}

const newestFirst = (a: Pin, b: Pin) => b.createdAt.localeCompare(a.createdAt);

/** By day, then the day's order; ideas (no day) last. */
function byDay(a: Stop, b: Stop): number {
  if (a.date !== b.date) {
    if (a.date === null) return 1;
    if (b.date === null) return -1;
    return a.date.localeCompare(b.date);
  }
  return a.order - b.order;
}

/**
 * Nothing typed: every pin (newest first) and every stop (by day).
 * Otherwise: stops and pins where EVERY word appears in the name, address or note (pins: also the type).
 */
export function searchTrip(stops: Stop[], pins: Pin[], query: string): TripSearchResult {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0)
    return { stops: [...stops].sort(byDay), pins: [...pins].sort(newestFirst) };

  const matches = (...fields: (string | null)[]) => {
    const text = fold(fields.filter(Boolean).join(' '));
    return words.every((word) => text.includes(word));
  };
  return {
    stops: stops.filter((s) => matches(s.name, s.address, s.note)).sort(byDay),
    pins: pins.filter((p) => matches(p.name, p.address, p.note, p.category)).sort(newestFirst),
  };
}
