import { tripDates, type Pin, type Stop, type Trip } from '@travlog/shared';
import { flagEmoji } from './countries';
import { describeDates } from './dates';
import { dayTitle, stopMeta } from './itinerary-format';
import { numberStops } from './maps/day-pins';
import { PIN_STYLE } from './maps/pin-style';

export interface ExportLine {
  /** "1", "2"… or "🛏" for a hotel */
  marker: string;
  time: string | null;
  name: string;
  /** How you get there, and the note */
  meta: string;
}

export interface ExportDay {
  title: string;
  lines: ExportLine[];
}

export interface TripExport {
  title: string;
  subtitle: string;
  days: ExportDay[];
  ideas: string[];
  pins: { label: string; name: string; note: string | null }[];
}

const byOrder = (a: Stop, b: Stop) => a.order - b.order;

function lines(stops: Stop[]): ExportLine[] {
  const numbers = numberStops(stops);
  return stops.map((stop) => ({
    marker: stop.kind === 'hotel' ? '🛏' : String(numbers.get(stop.id) ?? ''),
    time: stop.time,
    name: stop.name,
    meta: stopMeta(stop),
  }));
}

/** Everything worth sharing about a trip, in reading order. Days with nothing planned are left out. */
export function buildTripExport(trip: Trip, stops: Stop[], pins: Pin[]): TripExport {
  const dates = trip.startDate && trip.endDate ? tripDates(trip.startDate, trip.endDate) : [];
  const days: ExportDay[] = [];
  dates.forEach((date, i) => {
    const dayStops = stops.filter((s) => s.date === date).sort(byOrder);
    if (dayStops.length > 0)
      days.push({ title: `Day ${i + 1} · ${dayTitle(date)}`, lines: lines(dayStops) });
  });

  // Undated trips: their places are all "ideas", so list them as the plan
  const undated = stops.filter((s) => s.date === null).sort(byOrder);
  const ideas = dates.length > 0 ? undated.map((s) => s.name) : [];
  if (dates.length === 0 && undated.length > 0)
    days.push({ title: 'Places', lines: lines(undated) });

  return {
    title: `${flagEmoji(trip.destination)} ${trip.name}`,
    subtitle: describeDates(trip),
    days,
    ideas,
    pins: [...pins]
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((p) => ({ label: PIN_STYLE[p.category].label, name: p.name, note: p.note })),
  };
}

/** The export as plain text, for chat apps and notes. */
export function tripAsText(data: TripExport): string {
  const out: string[] = [data.title, data.subtitle];
  for (const day of data.days) {
    out.push('', day.title);
    for (const line of day.lines) {
      const head = line.marker === '🛏' ? '🛏' : `${line.marker}.`;
      const text = [line.time, line.name].filter(Boolean).join(' ');
      out.push(`${head} ${text}${line.meta ? ` · ${line.meta}` : ''}`);
    }
  }
  if (data.ideas.length > 0) out.push('', 'Ideas', ...data.ideas.map((name) => `• ${name}`));
  if (data.pins.length > 0) {
    out.push(
      '',
      'Pins',
      ...data.pins.map((p) => `• ${p.label}: ${p.name}${p.note ? ` · ${p.note}` : ''}`),
    );
  }
  out.push('', 'Planned with Travlog');
  return out.join('\n');
}
