import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  LEG_MODES,
  tripDates,
  type LegMode,
  type Stop,
  type StopKind,
  type Trip,
} from '@travlog/shared';
import { apiErrorMessage } from '../../core/api-error';
import { targetValue } from '../../core/dom';
import { ItineraryService } from '../../core/itinerary.service';
import { dayChipLabel } from '../../core/itinerary-format';
import { stopChanges } from '../../core/stop-changes';
import { KIND_OPTIONS, LEG_LABELS } from '../../core/stop-options';
import { TripsService } from '../../core/trips.service';

const IDEAS = 'ideas';

@Component({
  selector: 'tl-trip-stop-edit',
  imports: [RouterLink],
  templateUrl: './trip-stop-edit.html',
  styleUrl: './trip-stop-edit.scss',
})
export class TripStopEditPage implements OnInit {
  /** From /trips/:id/stops/:stopId */
  readonly id = input.required<string>();
  readonly stopId = input.required<string>();

  private readonly trips = inject(TripsService);
  private readonly itinerary = inject(ItineraryService);
  private readonly router = inject(Router);

  protected readonly IDEAS = IDEAS;
  protected readonly KIND_OPTIONS = KIND_OPTIONS;
  protected readonly LEG_MODES = LEG_MODES;
  protected readonly LEG_LABELS = LEG_LABELS;
  protected readonly dayChipLabel = dayChipLabel;
  protected readonly targetValue = targetValue;

  protected readonly trip = signal<Trip | null>(null);
  private readonly allStops = signal<Stop[]>([]);
  protected readonly loadError = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  // Form
  protected readonly name = signal('');
  protected readonly kind = signal<StopKind>('destination');
  protected readonly date = signal<string>(IDEAS);
  protected readonly arriveBy = signal<LegMode>('road');
  protected readonly time = signal('');
  protected readonly note = signal('');
  protected readonly flightNumber = signal('');
  protected readonly departs = signal('');
  protected readonly arrives = signal('');

  protected readonly stop = computed(
    () => this.allStops().find((s) => s.id === this.stopId()) ?? null,
  );

  protected readonly canEdit = computed(() => {
    const role = this.trip()?.myRole;
    return role === 'owner' || role === 'editor';
  });

  protected readonly days = computed(() => {
    const t = this.trip();
    return t?.startDate && t.endDate ? tripDates(t.startDate, t.endDate) : [];
  });

  /** The other stops on this stop's (saved) day, in order. */
  private readonly sameDay = computed(() => {
    const stop = this.stop();
    if (!stop) return [];
    return this.allStops()
      .filter((s) => s.date === stop.date)
      .sort((a, b) => a.order - b.order);
  });

  protected readonly position = computed(() =>
    this.sameDay().findIndex((s) => s.id === this.stopId()),
  );
  protected readonly dayCount = computed(() => this.sameDay().length);

  /** Reordering is only offered when the stop isn't also being moved to another day. */
  protected readonly canReorder = computed(() => {
    const stop = this.stop();
    const formDate = this.date() === IDEAS ? null : this.date();
    return !!stop && this.canEdit() && formDate === stop.date && this.dayCount() > 1;
  });

  protected readonly changes = computed(() => {
    const stop = this.stop();
    if (!stop) return {};
    return stopChanges(stop, {
      name: this.name(),
      kind: this.kind(),
      date: this.date() === IDEAS ? null : this.date(),
      arriveBy: this.arriveBy(),
      time: this.time(),
      note: this.note(),
      flight: { number: this.flightNumber(), departs: this.departs(), arrives: this.arrives() },
    });
  });

  protected readonly hasChanges = computed(() => Object.keys(this.changes()).length > 0);
  protected readonly valid = computed(() => {
    const name = this.name().trim();
    return name.length >= 1 && name.length <= 100 && this.note().length <= 500;
  });

  async ngOnInit(): Promise<void> {
    try {
      const [trip, stops] = await Promise.all([
        this.trips.get(this.id()),
        this.itinerary.list(this.id()),
      ]);
      this.trip.set(trip);
      this.allStops.set(stops);
      const stop = this.stop();
      if (!stop) {
        this.loadError.set('This stop no longer exists.');
        return;
      }
      this.fill(stop);
    } catch (err) {
      this.loadError.set(apiErrorMessage(err));
    }
  }

  private fill(stop: Stop): void {
    this.name.set(stop.name);
    this.kind.set(stop.kind);
    this.date.set(stop.date ?? IDEAS);
    this.arriveBy.set(stop.arriveBy ?? 'road');
    this.time.set(stop.time ?? '');
    this.note.set(stop.note ?? '');
    this.flightNumber.set(stop.flight?.number ?? '');
    this.departs.set(stop.flight?.departs ?? '');
    this.arrives.set(stop.flight?.arrives ?? '');
  }

  private backToDay(day: string): Promise<boolean> {
    return this.router.navigate(['/trips', this.id()], { queryParams: { day }, replaceUrl: true });
  }

  protected async save(): Promise<void> {
    if (!this.hasChanges() || !this.valid() || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.itinerary.update(this.id(), this.stopId(), this.changes());
      await this.backToDay(this.date());
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }

  /** Swap with the neighbour above (-1) or below (+1), then save the day's new order. */
  protected async move(direction: -1 | 1): Promise<void> {
    const stop = this.stop();
    const ids = this.sameDay().map((s) => s.id);
    const from = this.position();
    const to = from + direction;
    if (!stop || from < 0 || to < 0 || to >= ids.length || this.busy()) return;

    [ids[from], ids[to]] = [ids[to]!, ids[from]!];
    this.busy.set(true);
    this.error.set(null);
    try {
      this.allStops.set(await this.itinerary.reorder(this.id(), { date: stop.date, stopIds: ids }));
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }

  protected async remove(): Promise<void> {
    const stop = this.stop();
    if (!stop || !confirm(`Delete “${stop.name}” from the trip?`)) return;
    this.busy.set(true);
    try {
      await this.itinerary.remove(this.id(), stop.id);
      await this.backToDay(stop.date ?? IDEAS);
    } catch (err) {
      this.error.set(apiErrorMessage(err));
      this.busy.set(false);
    }
  }
}
