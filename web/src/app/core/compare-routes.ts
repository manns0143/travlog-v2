import { Injectable } from '@angular/core';
import type { LatLng, Pin, RouteMode, RouteResult, Stop } from '@travlog/shared';

/** One end of a route: you, or a place (a stop, a pin, or a Google place). */
export type Endpoint =
  | { kind: 'me' }
  | {
      kind: 'place';
      /** 'stop:<id>', 'pin:<id>' or 'g:<placeId>' */
      key: string;
      name: string;
      location: LatLng;
    };

export type PlaceEndpoint = Extract<Endpoint, { kind: 'place' }>;

export interface CompareRoute {
  id: string;
  from: Endpoint | null;
  to: Endpoint | null;
}

/** Walking is only asked for up to this straight-line distance (as v1). */
export const WALK_MAX_METRES = 15_000;
export const MAX_ROUTES = 8;
/** A route result is reused for this long. */
export const FRESH_MS = 10 * 60_000;

export const stopKey = (id: string) => `stop:${id}`;
export const pinKey = (id: string) => `pin:${id}`;

export const stopEndpoint = (s: Stop): PlaceEndpoint => ({
  kind: 'place',
  key: stopKey(s.id),
  name: s.name,
  location: s.location,
});

export const pinEndpoint = (p: Pin): PlaceEndpoint => ({
  kind: 'place',
  key: pinKey(p.id),
  name: p.name,
  location: p.location,
});

/** Straight-line distance in metres (good enough to decide "too far to walk"). */
export function metres(a: LatLng, b: LatLng): number {
  const r = Math.PI / 180;
  const x = (b.lng - a.lng) * r * Math.cos(((a.lat + b.lat) * r) / 2);
  const y = (b.lat - a.lat) * r;
  return Math.sqrt(x * x + y * y) * 6_371_000;
}

export function sameEndpoint(a: Endpoint | null, b: Endpoint | null): boolean {
  if (!a || !b) return a === b;
  if (a.kind === 'me' || b.kind === 'me') return a.kind === b.kind;
  return a.key === b.key;
}

/** Saved stops and pins are re-read from the trip: renamed = new name, deleted = null. Google places stay. */
export function refreshEndpoint(ep: Endpoint | null, stops: Stop[], pins: Pin[]): Endpoint | null {
  if (!ep || ep.kind === 'me') return ep;
  if (ep.key.startsWith('stop:')) {
    const stop = stops.find((s) => stopKey(s.id) === ep.key);
    return stop ? stopEndpoint(stop) : null;
  }
  if (ep.key.startsWith('pin:')) {
    const pin = pins.find((p) => pinKey(p.id) === ep.key);
    return pin ? pinEndpoint(pin) : null;
  }
  return ep;
}

/* ---------- Kept on this device, per trip ---------- */

const routesKey = (tripId: string) => `travlog.compare.${tripId}`;
const lastFromKey = (tripId: string) => `travlog.compare.lastFrom.${tripId}`;

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage full or blocked: Compare still works, it just isn't remembered
  }
}

function isLatLng(x: unknown): x is LatLng {
  const p = x as Record<string, unknown> | null;
  return !!p && typeof p['lat'] === 'number' && typeof p['lng'] === 'number';
}

/** Anything broken in storage becomes null instead of crashing the screen. */
function asEndpoint(x: unknown): Endpoint | null {
  if (!x || typeof x !== 'object') return null;
  const e = x as Record<string, unknown>;
  if (e['kind'] === 'me') return { kind: 'me' };
  const location = e['location'];
  if (
    e['kind'] === 'place' &&
    typeof e['key'] === 'string' &&
    typeof e['name'] === 'string' &&
    isLatLng(location)
  ) {
    return {
      kind: 'place',
      key: e['key'],
      name: e['name'],
      location: { lat: location.lat, lng: location.lng },
    };
  }
  return null;
}

export function loadRoutes(tripId: string): CompareRoute[] {
  const raw = read(routesKey(tripId));
  if (!Array.isArray(raw)) return [];
  return raw
    .flatMap((x: unknown) => {
      const r = x as Record<string, unknown> | null;
      if (!r || typeof r['id'] !== 'string') return [];
      return [{ id: r['id'], from: asEndpoint(r['from']), to: asEndpoint(r['to']) }];
    })
    .slice(-MAX_ROUTES);
}

export function saveRoutes(tripId: string, routes: CompareRoute[]): void {
  write(routesKey(tripId), routes);
}

export function loadLastFrom(tripId: string): Endpoint | null {
  return asEndpoint(read(lastFromKey(tripId)));
}

export function saveLastFrom(tripId: string, from: Endpoint): void {
  write(lastFromKey(tripId), from);
}

/* ---------- Results reused for 10 minutes (survives leaving the screen) ---------- */

/** ~11 m: a few metres of GPS wobble is the same route. */
const cacheKey = (mode: RouteMode, a: LatLng, b: LatLng) =>
  `${mode}|${a.lat.toFixed(4)},${a.lng.toFixed(4)}|${b.lat.toFixed(4)},${b.lng.toFixed(4)}`;

@Injectable({ providedIn: 'root' })
export class CompareCache {
  /** Replaceable in tests. */
  now: () => number = () => Date.now();
  private readonly entries = new Map<string, { at: number; route: RouteResult | null }>();

  /** undefined = not known; null = Google found no route. */
  get(mode: RouteMode, from: LatLng, to: LatLng): RouteResult | null | undefined {
    const key = cacheKey(mode, from, to);
    const hit = this.entries.get(key);
    if (!hit) return undefined;
    if (this.now() - hit.at > FRESH_MS) {
      this.entries.delete(key);
      return undefined;
    }
    return hit.route;
  }

  set(mode: RouteMode, from: LatLng, to: LatLng, route: RouteResult | null): void {
    this.entries.set(cacheKey(mode, from, to), { at: this.now(), route });
  }
}
