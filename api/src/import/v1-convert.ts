import type {
  CreatePinRequest,
  CreateStopRequest,
  IsoDate,
  LegMode,
  PinCategory,
  StopKind,
} from '@travlog/shared';

/* ---------- v1's shapes (Firebase Realtime Database) ---------- */

/** Firebase exports lists as objects keyed by id, or as arrays; accept both. */
type Listish<T> = Record<string, T> | T[] | null | undefined;

interface V1Stop {
  order: number;
  kind: 'flight' | 'airport' | 'hotel' | 'stop';
  name: string;
  time?: string;
  lat?: number;
  lng?: number;
  leg?: 'none' | 'road' | 'boat' | 'cable' | 'flight';
  note?: string;
  flight?: { from: string; to: string; dep: string; arr: string };
}

interface V1Day {
  date: IsoDate;
  city?: string;
  stops?: Listish<V1Stop>;
}

interface V1Pin {
  name: string;
  cat: PinCategory;
  lat: number;
  lng: number;
  note?: string | null;
  byName?: string;
  at?: number;
}

interface V1Note {
  title: string;
  byName?: string;
  at?: number;
  items?: Listish<{ text: string; done?: boolean; at?: number }>;
}

export interface V1Export {
  trip: { start?: IsoDate; days: Listish<V1Day> };
  pins?: Listish<V1Pin>;
  notes?: Listish<V1Note>;
}

/* ---------- What we'll create in v2 ---------- */

export interface ImportPlan {
  startDate: IsoDate;
  endDate: IsoDate;
  stops: CreateStopRequest[];
  pins: CreatePinRequest[];
  notes: { title: string; items: { text: string; done: boolean }[] }[];
}

const listOf = <T>(value: Listish<T>): T[] =>
  !value ? [] : Array.isArray(value) ? value.filter(Boolean) : Object.values(value);

const KIND: Record<Exclude<V1Stop['kind'], 'flight'>, StopKind> = {
  airport: 'destination',
  hotel: 'hotel',
  stop: 'destination',
};

/** v1's leg → v2's arriveBy ('road' is v2's default, so it's left empty). */
function arriveBy(leg: V1Stop['leg']): LegMode | null {
  return leg === 'boat' || leg === 'cable' || leg === 'flight' ? leg : null;
}

const joinNotes = (...parts: (string | null | undefined)[]) =>
  parts.filter((p): p is string => !!p && p.trim().length > 0).join(' · ') || null;

/**
 * Turns v1's trip into v2 requests.
 * v1 had flights as their own rows with no place; in v2 a flight is how you ARRIVE at the next stop.
 */
export function convertV1(data: V1Export): ImportPlan {
  const days = listOf(data.trip.days).sort((a, b) => a.date.localeCompare(b.date));
  if (days.length === 0) throw new Error('The v1 export has no days');

  const stops: CreateStopRequest[] = [];
  for (const day of days) {
    const rows = listOf(day.stops).sort((a, b) => a.order - b.order);
    let pendingFlight: V1Stop['flight'] | null = null;
    let order = 0;

    for (const row of rows) {
      if (row.kind === 'flight') {
        pendingFlight = row.flight ?? null;
        continue;
      }
      if (typeof row.lat !== 'number' || typeof row.lng !== 'number') continue; // nothing to put on a map

      const flight = pendingFlight;
      pendingFlight = null;
      stops.push({
        name: row.name.slice(0, 100),
        location: { lat: row.lat, lng: row.lng },
        date: day.date,
        kind: KIND[row.kind],
        arriveBy: flight ? 'flight' : arriveBy(row.leg),
        time: flight?.dep ?? row.time ?? null,
        flight: flight ? { number: null, departs: flight.dep, arrives: flight.arr } : null,
        note:
          joinNotes(flight ? `${flight.from} → ${flight.to}` : null, row.note)?.slice(0, 500) ??
          null,
      });
      order++;
    }

    // A flight at the end of a day (flying home): keep it as a note on the day's last stop
    if (pendingFlight && order > 0) {
      const last = stops[stops.length - 1]!;
      const f = pendingFlight;
      last.note =
        joinNotes(last.note, `Then flight ${f.from} → ${f.to} ${f.dep} → ${f.arr}`)?.slice(
          0,
          500,
        ) ?? null;
    }
  }

  const pins: CreatePinRequest[] = listOf(data.pins)
    .sort((a, b) => (a.at ?? 0) - (b.at ?? 0))
    .map((p) => ({
      name: p.name.slice(0, 80),
      location: { lat: p.lat, lng: p.lng },
      category: p.cat,
      note: joinNotes(p.note, p.byName ? `Added by ${p.byName}` : null)?.slice(0, 500) ?? null,
    }));

  const notes = listOf(data.notes)
    .sort((a, b) => (a.at ?? 0) - (b.at ?? 0))
    .map((n) => ({
      title: (n.title || 'Note').slice(0, 60),
      items: listOf(n.items)
        .sort((a, b) => (a.at ?? 0) - (b.at ?? 0))
        .filter((i) => i.text?.trim())
        .map((i) => ({ text: i.text.slice(0, 200), done: !!i.done })),
    }));

  return {
    startDate: days[0]!.date,
    endDate: days[days.length - 1]!.date,
    stops,
    pins,
    notes,
  };
}
