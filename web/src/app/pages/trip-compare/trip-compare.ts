import {
  Component,
  OnDestroy,
  OnInit,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  countryName,
  tripDates,
  type LatLng,
  type Pin,
  type RouteMode,
  type RouteResult,
  type Stop,
  type Trip,
} from '@travlog/shared';
import { PlaceSearch, type PlacePick } from '../../components/place-search/place-search';
import { apiErrorMessage } from '../../core/api-error';
import {
  CompareCache,
  MAX_ROUTES,
  WALK_MAX_METRES,
  loadLastFrom,
  loadRoutes,
  metres,
  pinEndpoint,
  pinKey,
  refreshEndpoint,
  saveLastFrom,
  saveRoutes,
  sameEndpoint,
  stopEndpoint,
  stopKey,
  type CompareRoute,
  type Endpoint,
  type PlaceEndpoint,
} from '../../core/compare-routes';
import { todayIso } from '../../core/dates';
import { DirectionsService } from '../../core/directions.service';
import { targetValue } from '../../core/dom';
import { ItineraryService } from '../../core/itinerary.service';
import { MyLocationService } from '../../core/maps/my-location.service';
import { PinsService } from '../../core/pins.service';
import { formatDistance, formatDuration, mapsDirectionsUrl } from '../../core/route-format';
import { TripsService } from '../../core/trips.service';

type ModeState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'ok'; route: RouteResult }
  | { kind: 'none' }
  | { kind: 'far' }
  | { kind: 'error'; message: string };

interface ModeRow {
  mode: RouteMode;
  label: string;
  /** Runs by itself; motorbike waits for a tap (small daily allowance) */
  auto: boolean;
}

export const MODE_ROWS: ModeRow[] = [
  { mode: 'walk', label: 'Walk', auto: true },
  { mode: 'driveTraffic', label: 'Car · with traffic', auto: true },
  { mode: 'motorbike', label: 'Motorbike', auto: false },
];

const IDLE: Record<RouteMode, ModeState> = {
  walk: { kind: 'idle' },
  drive: { kind: 'idle' },
  driveTraffic: { kind: 'idle' },
  motorbike: { kind: 'idle' },
};

const ROUTE_COLORS = [
  '#007aff',
  '#ff9500',
  '#af52de',
  '#34c759',
  '#ff2d55',
  '#5ac8fa',
  '#ffcc00',
  '#8e8e93',
];

type End = 'from' | 'to';
type CardStatus = 'incomplete' | 'same' | 'locating' | 'ready';

interface Option {
  key: string;
  label: string;
}

const newRoute = (from: Endpoint | null, to: Endpoint | null): CompareRoute => ({
  id: crypto.randomUUID(),
  from,
  to,
});
const usesMe = (r: CompareRoute) => r.from?.kind === 'me' || r.to?.kind === 'me';

/**
 * Compare several routes at once (as v1). Each card: From → To, walk + car by themselves,
 * motorbike on tap. Cards are kept on this device per trip; a new card starts from the last From.
 */
@Component({
  selector: 'tl-trip-compare',
  imports: [RouterLink, PlaceSearch],
  templateUrl: './trip-compare.html',
  styleUrl: './trip-compare.scss',
})
export class TripComparePage implements OnInit, OnDestroy {
  readonly id = input.required<string>();
  /** Optional ?day=, ?from=, ?to= (stop or pin ids) */
  readonly day = input<string | undefined>();
  readonly from = input<string | undefined>();
  readonly to = input<string | undefined>();

  private readonly trips = inject(TripsService);
  private readonly itinerary = inject(ItineraryService);
  private readonly pinsService = inject(PinsService);
  private readonly directions = inject(DirectionsService);
  private readonly cache = inject(CompareCache);
  protected readonly myLocation = inject(MyLocationService);

  protected readonly MODE_ROWS = MODE_ROWS;
  protected readonly MAX_ROUTES = MAX_ROUTES;
  protected readonly ENDS = ['from', 'to'] as const;
  protected readonly formatDuration = formatDuration;
  protected readonly formatDistance = formatDistance;

  protected readonly trip = signal<Trip | null>(null);
  private readonly stops = signal<Stop[]>([]);
  private readonly pins = signal<Pin[]>([]);
  protected readonly loadError = signal<string | null>(null);

  protected readonly routes = signal<CompareRoute[]>([]);
  private readonly results = signal<Record<string, Record<RouteMode, ModeState>>>({});
  /** The card and end whose Google search is open */
  protected readonly searching = signal<{ id: string; end: End } | null>(null);

  /** GPS was turned on by this screen, so it's turned off when leaving */
  private startedLocation = false;
  private hadFix = false;

  private readonly days = computed(() => {
    const t = this.trip();
    return t?.startDate && t.endDate ? tripDates(t.startDate, t.endDate) : [];
  });

  /** Stops, labelled "Day 3 · Tam Coc" or "Idea · Sapa", in trip order. */
  protected readonly stopOptions = computed<Option[]>(() => {
    const days = this.days();
    return [...this.stops()]
      .sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999') || a.order - b.order)
      .map((s) => ({
        key: stopKey(s.id),
        label: `${s.date ? `Day ${days.indexOf(s.date) + 1}` : 'Idea'} · ${s.name}`,
      }));
  });

  /** Pins, A to Z. */
  protected readonly pinOptions = computed<Option[]>(() =>
    [...this.pins()]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((p) => ({ key: pinKey(p.id), label: `Pin · ${p.name}` })),
  );

  protected readonly destinationName = computed(() => {
    const t = this.trip();
    return t ? countryName(t.destination) : '';
  });

  /** For the Google search: prefer places near the trip's stops. */
  protected readonly near = computed<LatLng | undefined>(() => {
    const stops = this.stops();
    if (stops.length === 0) return undefined;
    return {
      lat: stops.reduce((sum, s) => sum + s.location.lat, 0) / stops.length,
      lng: stops.reduce((sum, s) => sum + s.location.lng, 0) / stops.length,
    };
  });

  constructor() {
    // When your position arrives for the first time, work out the cards that were waiting for it
    effect(() => {
      const fix = this.myLocation.position() !== null;
      untracked(() => {
        if (fix && !this.hadFix) for (const r of this.routes()) if (usesMe(r)) this.compute(r);
        this.hadFix = fix;
      });
    });
  }

  async ngOnInit(): Promise<void> {
    try {
      const [trip, stops, pins] = await Promise.all([
        this.trips.get(this.id()),
        this.itinerary.list(this.id()),
        this.pinsService.list(this.id()),
      ]);
      this.trip.set(trip);
      this.stops.set(stops);
      this.pins.set(pins);

      this.routes.set(this.openingRoutes());
      this.save();
      for (const r of this.routes()) this.compute(r);
    } catch (err) {
      this.loadError.set(apiErrorMessage(err));
    }
  }

  ngOnDestroy(): void {
    if (this.startedLocation) this.myLocation.stop();
  }

  /** Saved cards, plus one for ?from/?to (unless it's the same as the last card). */
  private openingRoutes(): CompareRoute[] {
    const refresh = (ep: Endpoint | null) => refreshEndpoint(ep, this.stops(), this.pins());
    let routes = loadRoutes(this.id()).map((r) => ({
      ...r,
      from: refresh(r.from),
      to: refresh(r.to),
    }));

    const fromId = this.from();
    const toId = this.to();
    if (fromId || toId) {
      const from = fromId ? this.byId(fromId) : this.defaultFrom();
      const to = toId ? this.byId(toId) : null;
      const last = routes.at(-1);
      const repeat = !!last && sameEndpoint(last.from, from) && sameEndpoint(last.to, to);
      if (!repeat) routes = [...routes, newRoute(from, to)].slice(-MAX_ROUTES);
    } else if (routes.length === 0) {
      routes = [newRoute(this.defaultFrom(), null)];
    }
    return routes;
  }

  /** The last From you chose on this trip, else the day's hotel (or first stop), as v1. */
  private defaultFrom(): Endpoint | null {
    return refreshEndpoint(loadLastFrom(this.id()), this.stops(), this.pins()) ?? this.dayStart();
  }

  private dayStart(): Endpoint | null {
    const today = todayIso();
    const day = this.day() ?? (this.days().includes(today) ? today : undefined);
    const dayStops = this.stops()
      .filter((s) => s.date === day)
      .sort((a, b) => a.order - b.order);
    const start = dayStops.find((s) => s.kind === 'hotel') ?? dayStops[0];
    return start ? stopEndpoint(start) : null;
  }

  private byId(id: string): Endpoint | null {
    const stop = this.stops().find((s) => s.id === id);
    if (stop) return stopEndpoint(stop);
    const pin = this.pins().find((p) => p.id === id);
    return pin ? pinEndpoint(pin) : null;
  }

  private byKey(key: string): Endpoint | null {
    if (key.startsWith('stop:')) return this.byId(key.slice('stop:'.length));
    if (key.startsWith('pin:')) return this.byId(key.slice('pin:'.length));
    return null;
  }

  /* ---------- Cards ---------- */

  protected addRoute(): void {
    if (this.routes().length >= MAX_ROUTES) return;
    const r = newRoute(this.defaultFrom(), null);
    this.routes.update((all) => [...all, r]);
    this.save();
    this.compute(r);
  }

  protected remove(id: string): void {
    this.routes.update((all) => all.filter((r) => r.id !== id));
    this.results.update(({ [id]: _gone, ...rest }) => rest);
    if (this.searching()?.id === id) this.searching.set(null);
    this.save();
  }

  protected swap(id: string): void {
    const r = this.routes().find((x) => x.id === id);
    if (!r) return;
    this.replace({ ...r, from: r.to, to: r.from });
  }

  protected choose(id: string, end: End, event: Event): void {
    const value = targetValue(event);
    const r = this.routes().find((x) => x.id === id);
    if (!r) return;
    if (value === 'google') {
      // Keep showing the current choice; the search opens under the card
      (event.target as HTMLSelectElement).value = this.keyOf(r[end]);
      this.searching.set({ id, end });
      return;
    }
    const ep: Endpoint | null = value === 'me' ? { kind: 'me' } : this.byKey(value);
    if (ep) this.setEndpoint(r, end, ep);
  }

  protected onGooglePicked(pick: PlacePick): void {
    const open = this.searching();
    this.searching.set(null);
    const r = open && this.routes().find((x) => x.id === open.id);
    if (!open || !r) return;
    this.setEndpoint(r, open.end, {
      kind: 'place',
      key: `g:${pick.place.placeId}`,
      name: pick.suggestion.name,
      location: pick.place.location,
    });
  }

  private setEndpoint(r: CompareRoute, end: End, ep: Endpoint): void {
    if (end === 'from') saveLastFrom(this.id(), ep);
    this.replace(end === 'from' ? { ...r, from: ep } : { ...r, to: ep });
  }

  /** A changed card is a new object, so late answers for the old one are ignored. */
  private replace(next: CompareRoute): void {
    this.routes.update((all) => all.map((r) => (r.id === next.id ? next : r)));
    this.save();
    this.compute(next);
  }

  private save(): void {
    saveRoutes(this.id(), this.routes());
  }

  /* ---------- Routes ---------- */

  private coords(ep: Endpoint | null): LatLng | null {
    if (!ep) return null;
    if (ep.kind === 'place') return ep.location;
    const me = this.myLocation.position();
    return me ? { lat: me.lat, lng: me.lng } : null;
  }

  protected cardStatus(r: CompareRoute): CardStatus {
    if (!r.from || !r.to) return 'incomplete';
    if (sameEndpoint(r.from, r.to)) return 'same';
    if (!this.coords(r.from) || !this.coords(r.to)) return 'locating';
    return 'ready';
  }

  /** Clears a card's results and runs walk (if near enough) and car. */
  private compute(r: CompareRoute): void {
    this.results.update((all) => ({ ...all, [r.id]: { ...IDLE } }));
    const status = this.cardStatus(r);
    if (status === 'locating') {
      this.ensureLocation();
      return;
    }
    if (status !== 'ready') return;

    const far = metres(this.coords(r.from)!, this.coords(r.to)!) > WALK_MAX_METRES;
    if (far) this.setMode(r.id, 'walk', { kind: 'far' });
    else void this.run(r.id, 'walk');
    void this.run(r.id, 'driveTraffic');
  }

  private ensureLocation(): void {
    if (this.myLocation.status() !== 'off') return;
    this.startedLocation = true;
    this.myLocation.start();
  }

  protected async run(id: string, mode: RouteMode): Promise<void> {
    const r = this.routes().find((x) => x.id === id);
    if (!r || this.cardStatus(r) !== 'ready') return;
    const from = this.coords(r.from)!;
    const to = this.coords(r.to)!;

    const cached = this.cache.get(mode, from, to);
    if (cached !== undefined) {
      this.setMode(id, mode, cached ? { kind: 'ok', route: cached } : { kind: 'none' });
      return;
    }

    this.setMode(id, mode, { kind: 'loading' });
    try {
      const route = await this.directions.route({ from, to, mode });
      this.cache.set(mode, from, to, route);
      if (!this.routes().includes(r)) return; // the card changed meanwhile
      this.setMode(id, mode, route ? { kind: 'ok', route } : { kind: 'none' });
    } catch (err) {
      if (this.routes().includes(r))
        this.setMode(id, mode, { kind: 'error', message: apiErrorMessage(err) });
    }
  }

  private setMode(id: string, mode: RouteMode, state: ModeState): void {
    this.results.update((all) => ({ ...all, [id]: { ...(all[id] ?? IDLE), [mode]: state } }));
  }

  /* ---------- For the template ---------- */

  protected stateOf(id: string, mode: RouteMode): ModeState {
    return this.results()[id]?.[mode] ?? IDLE[mode];
  }

  /** The quickest of the card's routes found so far. */
  protected fastest(id: string): RouteMode | null {
    let best: { mode: RouteMode; seconds: number } | null = null;
    for (const row of MODE_ROWS) {
      const state = this.stateOf(id, row.mode);
      if (state.kind === 'ok' && (!best || state.route.durationSeconds < best.seconds)) {
        best = { mode: row.mode, seconds: state.route.durationSeconds };
      }
    }
    return best?.mode ?? null;
  }

  protected goUrl(r: CompareRoute, mode: RouteMode): string {
    const from = this.coords(r.from);
    const to = this.coords(r.to);
    return from && to ? mapsDirectionsUrl(from, to, mode) : '';
  }

  protected keyOf(ep: Endpoint | null): string {
    if (!ep) return '';
    return ep.kind === 'me' ? 'me' : ep.key;
  }

  /** A Google place isn't in the stop/pin lists, so it gets its own option. */
  protected googleOf(ep: Endpoint | null): PlaceEndpoint | null {
    return ep?.kind === 'place' && ep.key.startsWith('g:') ? ep : null;
  }

  protected color(index: number): string {
    return ROUTE_COLORS[index % ROUTE_COLORS.length]!;
  }
}
