import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  PIN_CATEGORIES,
  countryName,
  type LatLng,
  type PinCategory,
  type Stop,
  type Trip,
} from '@travlog/shared';
import { PlaceSearch, type PlacePick } from '../../components/place-search/place-search';
import { apiErrorMessage } from '../../core/api-error';
import { targetValue } from '../../core/dom';
import { ItineraryService } from '../../core/itinerary.service';
import { PIN_STYLE } from '../../core/maps/pin-style';
import { guessKind } from '../../core/place-kind';
import { PinsService } from '../../core/pins.service';
import { ToastService } from '../../core/toast.service';
import { TripsService } from '../../core/trips.service';
import { PlaceDetails } from '../../components/place-details/place-details';

@Component({
  selector: 'tl-trip-add-pin',
  imports: [RouterLink, PlaceSearch, PlaceDetails],
  templateUrl: './trip-add-pin.html',
  styleUrl: './trip-add-pin.scss',
})
export class TripAddPinPage implements OnInit {
  readonly id = input.required<string>();
  /** From ?q= (the trip search screen) */
  readonly q = input<string | undefined>();

  private readonly trips = inject(TripsService);
  private readonly itinerary = inject(ItineraryService);
  private readonly pinsService = inject(PinsService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  protected readonly CATEGORIES = PIN_CATEGORIES;
  protected readonly PIN_STYLE = PIN_STYLE;
  protected readonly targetValue = targetValue;

  protected readonly trip = signal<Trip | null>(null);
  private readonly stops = signal<Stop[]>([]);
  protected readonly loadError = signal<string | null>(null);

  protected readonly picked = signal<PlacePick | null>(null);
  protected readonly name = signal('');
  protected readonly category = signal<PinCategory>('sight');
  protected readonly note = signal('');
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  /** Photos, reviews and hours: only loaded when asked for (they use a small daily allowance) */
  protected readonly showInfo = signal(false);

  protected readonly destinationName = computed(() => {
    const t = this.trip();
    return t ? countryName(t.destination) : '';
  });

  protected readonly near = computed<LatLng | undefined>(() => {
    const stops = this.stops();
    if (stops.length === 0) return undefined;
    return {
      lat: stops.reduce((sum, s) => sum + s.location.lat, 0) / stops.length,
      lng: stops.reduce((sum, s) => sum + s.location.lng, 0) / stops.length,
    };
  });

  protected readonly canSave = computed(() => {
    const name = this.name().trim();
    return !!this.picked() && name.length > 0 && name.length <= 80;
  });

  async ngOnInit(): Promise<void> {
    try {
      const [trip, stops] = await Promise.all([
        this.trips.get(this.id()),
        this.itinerary.list(this.id()),
      ]);
      this.trip.set(trip);
      this.stops.set(stops);
      // Picked on the trip search screen: skip the search and go straight to the form
      const pick = (history.state as { pick?: PlacePick } | null)?.pick;
      if (pick) this.onPicked(pick);
    } catch (err) {
      this.loadError.set(apiErrorMessage(err));
    }
  }

  protected onPicked(pick: PlacePick): void {
    this.showInfo.set(false);
    this.picked.set(pick);
    this.name.set(pick.suggestion.name.slice(0, 80));
    const kind = guessKind([...pick.suggestion.types, ...pick.place.types]);
    this.category.set(kind === 'destination' ? 'sight' : kind);
  }

  protected async save(): Promise<void> {
    const picked = this.picked();
    if (!picked || !this.canSave() || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.pinsService.create(this.id(), {
        name: this.name().trim(),
        location: picked.place.location,
        category: this.category(),
        note: this.note().trim() || null,
        placeId: picked.place.placeId,
        address: picked.place.address || null,
      });
      await this.router.navigate(['/trips', this.id()], { replaceUrl: true });
      this.toast.show('Pin added');
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    } finally {
      this.saving.set(false);
    }
  }
}
