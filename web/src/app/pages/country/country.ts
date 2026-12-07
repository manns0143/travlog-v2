import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { geoBounds } from 'd3-geo';
import {
  countryName,
  isCountryCode,
  type CountryCode,
  type LatLng,
  type TripSummary,
} from '@travlog/shared';
import { TripMap } from '../../components/trip-map/trip-map';
import { apiErrorMessage } from '../../core/api-error';
import { flagEmoji } from '../../core/countries';
import { describeDates, tripTiming } from '../../core/dates';
import { CountriesGeoService } from '../../core/globe/countries-geo.service';
import { placesOnMap, type TripPlaces } from '../../core/globe/country-places';
import { ItineraryService } from '../../core/itinerary.service';
import { PinsService } from '../../core/pins.service';
import { ToastService } from '../../core/toast.service';
import { TripsService } from '../../core/trips.service';

interface TripRow {
  trip: TripSummary;
  places: number;
}

/** One country: a map of every place from your trips there, and the trips themselves. */
@Component({
  selector: 'tl-country',
  imports: [RouterLink, TripMap],
  templateUrl: './country.html',
  styleUrl: './country.scss',
})
export class CountryPage implements OnInit {
  /** From /countries/:code */
  readonly code = input.required<string>();

  private readonly trips = inject(TripsService);
  private readonly itinerary = inject(ItineraryService);
  private readonly pinsService = inject(PinsService);
  private readonly geo = inject(CountriesGeoService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  protected readonly describeDates = describeDates;

  protected readonly rows = signal<TripRow[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);
  private readonly places = signal<TripPlaces[]>([]);
  private readonly outline = signal<LatLng[] | null>(null);

  protected readonly valid = computed(() => isCountryCode(this.code().toUpperCase()));
  private readonly country = computed(() => this.code().toUpperCase() as CountryCode);
  protected readonly title = computed(() =>
    this.valid()
      ? `${flagEmoji(this.country())} ${countryName(this.country())}`
      : 'Unknown country',
  );
  protected readonly name = computed(() => (this.valid() ? countryName(this.country()) : ''));

  /** Been here already: a trip that's over, happening now, or has no dates (same rule as the globe). */
  protected readonly hasVisited = computed(
    () => this.rows()?.some((row) => tripTiming(row.trip) !== 'upcoming') ?? false,
  );

  protected readonly onMap = computed(() => placesOnMap(this.places()));

  /** Frame every place; with none, frame the country's outline. */
  protected readonly frame = computed<LatLng[] | null>(() => {
    const items = this.onMap().items;
    if (items.length > 0) return items.map((p) => p.location);
    return this.outline();
  });

  ngOnInit(): void {
    if (!this.valid()) return;
    void this.loadOutline();
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const mine = (await this.trips.list()).filter((t) => t.destination === this.country());
      const places = await Promise.all(
        mine.map(async (trip) => {
          const [stops, pins] = await Promise.all([
            this.itinerary.list(trip.id),
            this.pinsService.list(trip.id),
          ]);
          return { tripId: trip.id, stops, pins };
        }),
      );
      this.places.set(places);
      this.rows.set(
        mine.map((trip, i) => ({ trip, places: places[i]!.stops.length + places[i]!.pins.length })),
      );
      this.error.set(null);
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    }
  }

  /** The country's corners, from the globe's outline file (for countries with no places yet). */
  private async loadOutline(): Promise<void> {
    try {
      const shape = await this.geo.find(this.country());
      if (!shape) return;
      const [[west, south], [east, north]] = geoBounds(shape);
      this.outline.set([
        { lat: south, lng: west },
        { lat: north, lng: east },
      ]);
    } catch {
      // the map just stays on the world view
    }
  }

  /** "I've been here": a trip with only a country. Dates and places can come later. */
  protected async markVisited(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      const trip = await this.trips.create({ destination: this.country() });
      await this.load();
      this.toast.show('Added to your globe', 6000, {
        label: 'Undo',
        run: () => void this.undoVisited(trip.id),
      });
    } catch (err) {
      this.toast.show(apiErrorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }

  private async undoVisited(tripId: string): Promise<void> {
    try {
      await this.trips.remove(tripId);
      await this.load();
    } catch (err) {
      this.toast.show(apiErrorMessage(err));
    }
  }

  protected openPlace(id: string): void {
    const target = this.onMap().targets.get(id);
    if (!target) return;
    void this.router.navigate(target.path, target.day ? { queryParams: { day: target.day } } : {});
  }
}
