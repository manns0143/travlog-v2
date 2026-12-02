import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  LEG_MODES,
  countryName,
  tripDates,
  type LatLng,
  type LegMode,
  type Stop,
  type StopKind,
  type Trip,
} from '@travlog/shared';
import { PlaceSearch, type PlacePick } from '../../components/place-search/place-search';
import { apiErrorMessage } from '../../core/api-error';
import { targetValue } from '../../core/dom';
import { ItineraryService } from '../../core/itinerary.service';
import { dayChipLabel } from '../../core/itinerary-format';
import { guessKind } from '../../core/place-kind';
import { KIND_OPTIONS, LEG_LABELS } from '../../core/stop-options';
import { TripsService } from '../../core/trips.service';

const IDEAS = 'ideas';

@Component({
  selector: 'tl-trip-add-stop',
  imports: [RouterLink, PlaceSearch],
  templateUrl: './trip-add-stop.html',
  styleUrl: './trip-add-stop.scss',
})
export class TripAddStopPage implements OnInit {
  readonly id = input.required<string>();
  /** ?day= from the trip page: which day to add to */
  readonly day = input<string | undefined>();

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
  private readonly existing = signal<Stop[]>([]);
  protected readonly loadError = signal<string | null>(null);

  // The picked place and the form
  protected readonly picked = signal<PlacePick | null>(null);
  protected readonly name = signal('');
  protected readonly kind = signal<StopKind>('destination');
  protected readonly date = signal<string>(IDEAS);
  protected readonly arriveBy = signal<LegMode>('road');
  protected readonly time = signal('');
  protected readonly flightNumber = signal('');
  protected readonly departs = signal('');
  protected readonly arrives = signal('');
  protected readonly saving = signal(false);
  protected readonly saveError = signal<string | null>(null);

  protected readonly destinationName = computed(() => {
    const t = this.trip();
    return t ? countryName(t.destination) : '';
  });

  protected readonly days = computed(() => {
    const t = this.trip();
    return t?.startDate && t.endDate ? tripDates(t.startDate, t.endDate) : [];
  });

  /** The middle of the trip's existing stops, so suggestions favour that area. */
  protected readonly near = computed<LatLng | undefined>(() => {
    const stops = this.existing();
    if (stops.length === 0) return undefined;
    return {
      lat: stops.reduce((sum, s) => sum + s.location.lat, 0) / stops.length,
      lng: stops.reduce((sum, s) => sum + s.location.lng, 0) / stops.length,
    };
  });

  protected readonly canSave = computed(
    () => !!this.picked() && this.name().trim().length > 0 && this.name().trim().length <= 100,
  );

  async ngOnInit(): Promise<void> {
    try {
      const [trip, stops] = await Promise.all([
        this.trips.get(this.id()),
        this.itinerary.list(this.id()),
      ]);
      this.trip.set(trip);
      this.existing.set(stops);
      const wanted = this.day();
      this.date.set(wanted && this.days().includes(wanted) ? wanted : IDEAS);
    } catch (err) {
      this.loadError.set(apiErrorMessage(err));
    }
  }

  protected onPicked(pick: PlacePick): void {
    this.picked.set(pick);
    this.name.set(pick.suggestion.name);
    this.kind.set(guessKind([...pick.suggestion.types, ...pick.place.types]));
  }

  protected changePlace(): void {
    this.picked.set(null);
    this.saveError.set(null);
  }

  protected async save(): Promise<void> {
    const picked = this.picked();
    if (!picked || !this.canSave() || this.saving()) return;

    const date = this.date() === IDEAS ? null : this.date();
    const arriveBy = this.arriveBy();
    this.saving.set(true);
    this.saveError.set(null);
    try {
      await this.itinerary.create(this.id(), {
        name: this.name().trim(),
        location: picked.place.location,
        placeId: picked.place.placeId,
        address: picked.place.address || null,
        kind: this.kind(),
        date,
        arriveBy: arriveBy === 'road' ? null : arriveBy,
        time: this.time() || null,
        flight:
          arriveBy === 'flight'
            ? {
                number: this.flightNumber().trim() || null,
                departs: this.departs() || null,
                arrives: this.arrives() || null,
              }
            : null,
      });
      await this.router.navigate(['/trips', this.id()], {
        queryParams: { day: this.date() },
        replaceUrl: true,
      });
    } catch (err) {
      this.saveError.set(apiErrorMessage(err));
    } finally {
      this.saving.set(false);
    }
  }
}
