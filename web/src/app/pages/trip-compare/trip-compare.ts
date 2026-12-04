import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { LatLng, Pin, RouteMode, RouteResult, Stop, Trip } from '@travlog/shared';
import { tripDates } from '@travlog/shared';
import { apiErrorMessage } from '../../core/api-error';
import { todayIso } from '../../core/dates';
import { DirectionsService } from '../../core/directions.service';
import { targetValue } from '../../core/dom';
import { ItineraryService } from '../../core/itinerary.service';
import { PinsService } from '../../core/pins.service';
import { formatDistance, formatDuration, mapsDirectionsUrl } from '../../core/route-format';
import { TripsService } from '../../core/trips.service';

type ModeState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'ok'; route: RouteResult }
  | { kind: 'none' }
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

/** A stop or a pin: anything with a name and a position. */
interface Place {
  id: string;
  label: string;
  location: LatLng;
}

@Component({
  selector: 'tl-trip-compare',
  imports: [RouterLink],
  templateUrl: './trip-compare.html',
  styleUrl: './trip-compare.scss',
})
export class TripComparePage implements OnInit {
  readonly id = input.required<string>();
  /** Optional ?day=, ?from=, ?to= (stop or pin ids) */
  readonly day = input<string | undefined>();
  readonly from = input<string | undefined>();
  readonly to = input<string | undefined>();

  private readonly trips = inject(TripsService);
  private readonly itinerary = inject(ItineraryService);
  private readonly pinsService = inject(PinsService);
  private readonly directions = inject(DirectionsService);

  protected readonly MODE_ROWS = MODE_ROWS;
  protected readonly formatDuration = formatDuration;
  protected readonly formatDistance = formatDistance;

  protected readonly trip = signal<Trip | null>(null);
  private readonly stops = signal<Stop[]>([]);
  private readonly pins = signal<Pin[]>([]);
  protected readonly loadError = signal<string | null>(null);
  protected readonly fromId = signal('');
  protected readonly toId = signal('');
  protected readonly results = signal<Record<RouteMode, ModeState>>({ ...IDLE });

  /** Remembered for this visit, so switching back and forth doesn't ask Google again. */
  private readonly cache = new Map<string, RouteResult | null>();

  private readonly days = computed(() => {
    const t = this.trip();
    return t?.startDate && t.endDate ? tripDates(t.startDate, t.endDate) : [];
  });

  /** Stops, labelled "Day 3 · Tam Coc" or "Idea · Sapa", in trip order. */
  protected readonly stopOptions = computed<Place[]>(() => {
    const days = this.days();
    return [...this.stops()]
      .sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999') || a.order - b.order)
      .map((s) => ({
        id: s.id,
        label: `${s.date ? `Day ${days.indexOf(s.date) + 1}` : 'Idea'} · ${s.name}`,
        location: s.location,
      }));
  });

  /** Pins, A to Z. */
  protected readonly pinOptions = computed<Place[]>(() =>
    [...this.pins()]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((p) => ({ id: p.id, label: `Pin · ${p.name}`, location: p.location })),
  );

  private readonly places = computed(() => [...this.stopOptions(), ...this.pinOptions()]);
  protected readonly fromPlace = computed(
    () => this.places().find((p) => p.id === this.fromId()) ?? null,
  );
  protected readonly toPlace = computed(
    () => this.places().find((p) => p.id === this.toId()) ?? null,
  );
  protected readonly samePlace = computed(() => !!this.fromId() && this.fromId() === this.toId());

  /** The quickest of the routes found so far. */
  protected readonly fastest = computed<RouteMode | null>(() => {
    let best: { mode: RouteMode; seconds: number } | null = null;
    for (const row of MODE_ROWS) {
      const state = this.results()[row.mode];
      if (state.kind === 'ok' && (!best || state.route.durationSeconds < best.seconds)) {
        best = { mode: row.mode, seconds: state.route.durationSeconds };
      }
    }
    return best?.mode ?? null;
  });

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

      // Default From: that day's hotel, else its first stop (like v1). No ?day = today, during the trip.
      const today = todayIso();
      const day = this.day() ?? (this.days().includes(today) ? today : undefined);
      const dayStops = stops.filter((s) => s.date === day).sort((a, b) => a.order - b.order);
      const start = dayStops.find((s) => s.kind === 'hotel') ?? dayStops[0];
      this.fromId.set(this.from() ?? start?.id ?? '');
      this.toId.set(this.to() ?? '');
      this.compare();
    } catch (err) {
      this.loadError.set(apiErrorMessage(err));
    }
  }

  protected choose(which: 'from' | 'to', event: Event): void {
    (which === 'from' ? this.fromId : this.toId).set(targetValue(event));
    this.compare();
  }

  protected swap(): void {
    const from = this.fromId();
    this.fromId.set(this.toId());
    this.toId.set(from);
    this.compare();
  }

  /** Clears the results and runs the automatic modes for the current pair. */
  private compare(): void {
    this.results.set({ ...IDLE });
    if (!this.fromPlace() || !this.toPlace() || this.samePlace()) return;
    for (const row of MODE_ROWS) if (row.auto) void this.run(row.mode);
  }

  protected async run(mode: RouteMode): Promise<void> {
    const from = this.fromPlace();
    const to = this.toPlace();
    if (!from || !to) return;

    const key = `${from.id}|${to.id}|${mode}`;
    const set = (state: ModeState) => this.results.update((all) => ({ ...all, [mode]: state }));

    if (this.cache.has(key)) {
      const cached = this.cache.get(key)!;
      set(cached ? { kind: 'ok', route: cached } : { kind: 'none' });
      return;
    }

    set({ kind: 'loading' });
    try {
      const route = await this.directions.route({ from: from.location, to: to.location, mode });
      // Ignore an answer that arrives after the user changed From/To
      if (this.fromId() !== from.id || this.toId() !== to.id) return;
      this.cache.set(key, route);
      set(route ? { kind: 'ok', route } : { kind: 'none' });
    } catch (err) {
      set({ kind: 'error', message: apiErrorMessage(err) });
    }
  }

  protected goUrl(mode: RouteMode): string {
    const from = this.fromPlace();
    const to = this.toPlace();
    return from && to ? mapsDirectionsUrl(from.location, to.location, mode) : '';
  }
}
