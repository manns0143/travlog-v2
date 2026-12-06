import {
  Component,
  OnDestroy,
  OnInit,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  countryName,
  tripDates,
  type CountryCode,
  type DayLines,
  type Pin,
  type Stop,
  type Trip,
  type TripLiveMessage,
} from '@travlog/shared';
import { TripMap } from '../../components/trip-map/trip-map';
import { apiErrorMessage, isNotFound } from '../../core/api-error';
import { flagEmoji } from '../../core/countries';
import { describeDates, todayIso, tripTiming } from '../../core/dates';
import { ItineraryService } from '../../core/itinerary.service';
import { dayChipLabel, dayTitle, stopMeta } from '../../core/itinerary-format';
import { applyLiveStops, describeLiveEvent } from '../../core/live/apply-live';
import { applyLivePins, describePinEvent } from '../../core/live/apply-pins';
import { LiveService } from '../../core/live/live.service';
import { numberStops } from '../../core/maps/day-pins';
import { PIN_STYLE } from '../../core/maps/pin-style';
import { MeService } from '../../core/me.service';
import { PinsService } from '../../core/pins.service';
import { roleLabel } from '../../core/roles';
import { SharingService } from '../../core/sharing.service';
import { ToastService } from '../../core/toast.service';
import { TripsService } from '../../core/trips.service';

type PageState =
  | { kind: 'loading' }
  | { kind: 'not-found' }
  | { kind: 'error'; message: string }
  | { kind: 'ok'; trip: Trip };

/** The "day" that holds stops without a date. */
const IDEAS = 'ideas';

@Component({
  selector: 'tl-trip-detail',
  imports: [RouterLink, TripMap],
  templateUrl: './trip-detail.html',
  styleUrl: './trip-detail.scss',
})
export class TripDetailPage implements OnInit, OnDestroy {
  /** From the URL /trips/:id */
  readonly id = input.required<string>();
  /** From ?day=YYYY-MM-DD (or 'ideas') */
  readonly day = input<string | undefined>();

  private readonly trips = inject(TripsService);
  private readonly itinerary = inject(ItineraryService);
  private readonly pinsService = inject(PinsService);
  private readonly sharing = inject(SharingService);
  private readonly meService = inject(MeService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly live = inject(LiveService);

  protected readonly IDEAS = IDEAS;
  protected readonly state = signal<PageState>({ kind: 'loading' });
  protected readonly stops = signal<Stop[]>([]);
  protected readonly pins = signal<Pin[]>([]);
  protected readonly showPins = signal(true);
  private readonly linesByDate = signal<Record<string, DayLines>>({});
  protected readonly selectedStopId = signal<string | null>(null);
  protected readonly leaveError = signal<string | null>(null);

  private stopWatching: (() => void) | null = null;

  protected readonly flag = flagEmoji;
  protected readonly countryName = (code: CountryCode) => countryName(code);
  protected readonly roleLabel = roleLabel;
  protected readonly describeDates = describeDates;
  protected readonly dayChipLabel = dayChipLabel;
  protected readonly dayTitle = dayTitle;
  protected readonly stopMeta = stopMeta;
  protected readonly pinStyle = PIN_STYLE;

  protected readonly trip = computed(() => {
    const s = this.state();
    return s.kind === 'ok' ? s.trip : null;
  });

  protected readonly myRole = computed(() => this.trip()?.myRole ?? null);
  protected readonly canEdit = computed(
    () => this.myRole() === 'owner' || this.myRole() === 'editor',
  );

  /** Every day of the trip, or none for a trip without dates. */
  protected readonly days = computed(() => {
    const t = this.trip();
    return t?.startDate && t.endDate ? tripDates(t.startDate, t.endDate) : [];
  });

  /** ?day if valid; otherwise today during the trip, day 1 before it, the last day after (v1 rule). */
  protected readonly selectedDate = computed(() => {
    const days = this.days();
    const wanted = this.day();
    if (wanted && (wanted === IDEAS || days.includes(wanted))) return wanted;
    if (days.length === 0) return IDEAS;
    const today = todayIso();
    if (days.includes(today)) return today;
    return today < days[0]! ? days[0]! : days[days.length - 1]!;
  });

  protected readonly dayIndex = computed(() => this.days().indexOf(this.selectedDate()));

  protected readonly dayStops = computed(() => {
    const date = this.selectedDate();
    return this.stops()
      .filter((s) => (date === IDEAS ? s.date === null : s.date === date))
      .sort((a, b) => a.order - b.order);
  });

  protected readonly numbers = computed(() => numberStops(this.dayStops()));
  protected readonly ideasCount = computed(
    () => this.stops().filter((s) => s.date === null).length,
  );
  protected readonly dayLines = computed(() => this.linesByDate()[this.selectedDate()] ?? null);

  protected readonly timingLabel = computed(() => {
    const t = this.trip();
    if (!t) return null;
    const timing = tripTiming(t);
    return timing === 'now' ? 'Happening now' : timing === 'upcoming' ? 'Upcoming' : null;
  });

  constructor() {
    // Load the lines for the selected day (once per day; ideas have no lines)
    effect(() => {
      const t = this.trip();
      const date = this.selectedDate();
      if (!t || date === IDEAS) return;
      untracked(() => void this.loadLines(t.id, date));
    });

    // Keep the selected day chip in view
    afterRenderEffect(() => {
      this.selectedDate();
      document
        .querySelector('.chips .chip.on')
        ?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    });
  }

  async ngOnInit(): Promise<void> {
    try {
      const [trip, stops, pins] = await Promise.all([
        this.trips.get(this.id()),
        this.itinerary.list(this.id()),
        this.pinsService.list(this.id()),
      ]);
      this.stops.set(stops);
      this.pins.set(pins);
      this.state.set({ kind: 'ok', trip });

      // From now on, friends' changes arrive live
      this.stopWatching = this.live.watchTrip(trip.id, {
        onEvent: (message) => this.onLive(message),
        onAccessLost: () => this.lose('You no longer have access to this trip.'),
        onResync: () => void this.resync(),
      });
    } catch (err) {
      this.state.set(
        isNotFound(err) ? { kind: 'not-found' } : { kind: 'error', message: apiErrorMessage(err) },
      );
    }
  }

  ngOnDestroy(): void {
    this.stopWatching?.();
  }

  /** "you", the member's name, or "Former member". */
  protected memberName(userId: string): string {
    if (userId === this.meService.me()?.id) return 'you';
    return this.trip()?.members.find((m) => m.userId === userId)?.name ?? 'Former member';
  }

  protected openPin(pinId: string): void {
    void this.router.navigate(['/trips', this.id(), 'pins', pinId]);
  }

  /* ---------- Live updates ---------- */

  private onLive(message: TripLiveMessage): void {
    const before = this.stops();
    const pinsBefore = this.pins();
    const nextPins = applyLivePins(pinsBefore, message);
    if (nextPins) this.pins.set(nextPins);
    const fromSomeoneElse = message.by.userId !== this.meService.me()?.id;

    const update = applyLiveStops(before, message);
    if (update) {
      this.stops.set(update.stops);
      this.refreshLines(update.touched);
    }

    switch (message.type) {
      case 'trip.updated': {
        const current = this.trip();
        if (current) {
          const datesMoved =
            current.startDate !== message.trip.startDate ||
            current.endDate !== message.trip.endDate;
          // Events never carry roles: keep my own
          this.state.set({ kind: 'ok', trip: { ...message.trip, myRole: current.myRole } });
          if (datesMoved) this.refreshLines('all');
        }
        break;
      }
      case 'members.changed':
        void this.reloadTrip(); // my own role may have changed
        break;
      case 'trip.deleted':
        this.lose(fromSomeoneElse ? `${message.by.name} deleted this trip.` : 'Trip deleted.');
        return;
    }

    if (fromSomeoneElse) {
      const text = describeLiveEvent(message, before) ?? describePinEvent(message, pinsBefore);
      if (text) this.toast.show(text);
    }
  }

  /** Forget the lines of changed days, and redraw the one on screen. */
  private refreshLines(touched: (string | null)[] | 'all'): void {
    const trip = this.trip();
    if (!trip) return;
    if (touched === 'all') {
      this.linesByDate.set({});
    } else {
      this.linesByDate.update((all) => {
        const copy = { ...all };
        for (const date of touched) if (date) delete copy[date];
        return copy;
      });
    }
    const selected = this.selectedDate();
    if (selected !== IDEAS && (touched === 'all' || touched.includes(selected))) {
      void this.loadLines(trip.id, selected);
    }
  }

  /** After a reconnect: anything may have changed while we weren't listening. */
  private async resync(): Promise<void> {
    try {
      const [trip, stops, pins] = await Promise.all([
        this.trips.get(this.id()),
        this.itinerary.list(this.id()),
        this.pinsService.list(this.id()),
      ]);
      this.stops.set(stops);
      this.pins.set(pins);
      this.state.set({ kind: 'ok', trip });
      this.refreshLines('all');
    } catch (err) {
      if (isNotFound(err)) this.lose('You no longer have access to this trip.');
      // Other errors: keep what's on screen; the next reconnect tries again
    }
  }

  private async reloadTrip(): Promise<void> {
    try {
      this.state.set({ kind: 'ok', trip: await this.trips.get(this.id()) });
    } catch (err) {
      if (isNotFound(err)) this.lose('You no longer have access to this trip.');
    }
  }

  private lose(message: string): void {
    this.stopWatching?.();
    this.stopWatching = null;
    this.toast.show(message);
    void this.router.navigateByUrl('/', { replaceUrl: true });
  }

  /* ---------- Page actions ---------- */

  private async loadLines(tripId: string, date: string): Promise<void> {
    if (this.linesByDate()[date]) return;
    try {
      const lines = await this.itinerary.lines(tripId, date);
      this.linesByDate.update((all) => ({ ...all, [date]: lines }));
    } catch {
      // Lines are a nice-to-have: the pins and the list still work without them
    }
  }

  protected selectDay(date: string): void {
    this.selectedStopId.set(null);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { day: date },
      replaceUrl: true,
    });
  }

  protected selectStop(stopId: string): void {
    this.selectedStopId.set(stopId);
    document
      .getElementById(`stop-${stopId}`)
      ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  protected async leave(): Promise<void> {
    const trip = this.trip();
    const me = this.meService.me();
    if (!trip || !me) return;
    if (!confirm(`Leave “${trip.name}”? You’ll need a new invite to rejoin.`)) return;

    this.leaveError.set(null);
    try {
      await this.sharing.removeMember(trip.id, me.id);
      this.stopWatching?.();
      this.stopWatching = null;
      await this.router.navigateByUrl('/', { replaceUrl: true });
    } catch (err) {
      this.leaveError.set(apiErrorMessage(err));
    }
  }
}
