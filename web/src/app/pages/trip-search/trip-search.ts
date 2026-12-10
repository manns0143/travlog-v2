import { Component, OnDestroy, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { LatLng, Pin, PlaceSearchHit, PlaceSuggestion, Stop, Trip } from '@travlog/shared';
import type { PlacePick } from '../../components/place-search/place-search';
import { apiErrorMessage } from '../../core/api-error';
import { targetValue } from '../../core/dom';
import { ItineraryService } from '../../core/itinerary.service';
import { dayTitle, stopMeta } from '../../core/itinerary-format';
import { PIN_STYLE } from '../../core/maps/pin-style';
import { MeService } from '../../core/me.service';
import { PinsService } from '../../core/pins.service';
import { PlacesService } from '../../core/places.service';
import { searchTrip } from '../../core/trip-search';
import { TripsService } from '../../core/trips.service';

/** Google starts helping from this many letters. */
const GOOGLE_MIN = 3;
/** Wait for a pause in typing before asking Google. */
const GOOGLE_PAUSE_MS = 350;
const newSession = () => crypto.randomUUID();

/**
 * Search one trip. Stops and pins are searched locally (instant, free).
 * Editors also get Google places after 3+ letters (quick search, up to 5),
 * and can tap "More results" for Google's full search (up to 20).
 * Tapping a Google place opens Add a pin with it picked.
 */
@Component({
  selector: 'tl-trip-search',
  imports: [RouterLink],
  templateUrl: './trip-search.html',
  styleUrl: './trip-search.scss',
})
export class TripSearchPage implements OnInit, OnDestroy {
  readonly id = input.required<string>();

  private readonly trips = inject(TripsService);
  private readonly itinerary = inject(ItineraryService);
  private readonly pinsService = inject(PinsService);
  private readonly places = inject(PlacesService);
  private readonly meService = inject(MeService);
  private readonly router = inject(Router);

  protected readonly dayTitle = dayTitle;
  protected readonly stopMeta = stopMeta;
  protected readonly pinStyle = PIN_STYLE;

  protected readonly trip = signal<Trip | null>(null);
  private readonly stops = signal<Stop[]>([]);
  private readonly pins = signal<Pin[]>([]);
  protected readonly loadError = signal<string | null>(null);
  protected readonly query = signal('');

  protected readonly typed = computed(() => this.query().trim());
  protected readonly result = computed(() => searchTrip(this.stops(), this.pins(), this.query()));

  protected readonly canEdit = computed(() => {
    const role = this.trip()?.myRole;
    return role === 'owner' || role === 'editor';
  });

  // ---- Google quick search (automatic) ----
  private readonly google = signal<PlaceSuggestion[]>([]);
  protected readonly googleBusy = signal(false);
  protected readonly googleError = signal<string | null>(null);
  /** placeId being opened, so a double tap doesn't open twice */
  protected readonly opening = signal<string | null>(null);
  /** Typing + the final pick = one Google session */
  private session = newSession();
  private debounce: ReturnType<typeof setTimeout> | undefined;

  // ---- Google full search (on tap) ----
  /** null = not asked yet for this text */
  private readonly moreRaw = signal<PlaceSearchHit[] | null>(null);
  protected readonly moreBusy = signal(false);
  protected readonly moreError = signal<string | null>(null);

  protected readonly showGoogle = computed(
    () => this.canEdit() && this.typed().length >= GOOGLE_MIN,
  );

  /** Places already on the trip (as a stop or a pin) aren't offered again. */
  private readonly savedPlaceIds = computed(
    () =>
      new Set(
        [...this.stops(), ...this.pins()].map((x) => x.placeId).filter((id): id is string => !!id),
      ),
  );
  protected readonly googleHits = computed(() =>
    this.google().filter((g) => !this.savedPlaceIds().has(g.placeId)),
  );
  protected readonly moreAsked = computed(() => this.moreRaw() !== null);
  /** Full-search places not already saved and not already in the quick results. */
  protected readonly moreHits = computed(() => {
    const shown = new Set(this.googleHits().map((g) => g.placeId));
    return (this.moreRaw() ?? []).filter(
      (h) => !this.savedPlaceIds().has(h.placeId) && !shown.has(h.placeId),
    );
  });
  protected readonly anyGoogle = computed(
    () => this.googleHits().length > 0 || this.moreHits().length > 0,
  );

  /** Prefer Google places near the trip's stops. */
  private readonly near = computed<LatLng | undefined>(() => {
    const stops = this.stops();
    if (stops.length === 0) return undefined;
    return {
      lat: stops.reduce((sum, s) => sum + s.location.lat, 0) / stops.length,
      lng: stops.reduce((sum, s) => sum + s.location.lng, 0) / stops.length,
    };
  });

  async ngOnInit(): Promise<void> {
    try {
      const [trip, stops, pins] = await Promise.all([
        this.trips.get(this.id()),
        this.itinerary.list(this.id()),
        this.pinsService.list(this.id()),
      ]);
      this.stops.set(stops);
      this.pins.set(pins);
      this.trip.set(trip);
    } catch (err) {
      this.loadError.set(apiErrorMessage(err));
    }
  }

  ngOnDestroy(): void {
    clearTimeout(this.debounce);
  }

  protected onType(event: Event): void {
    const text = targetValue(event);
    this.query.set(text);
    this.googleError.set(null);
    // New text: the full-search results were for the old text
    this.moreRaw.set(null);
    this.moreBusy.set(false);
    this.moreError.set(null);
    clearTimeout(this.debounce);
    const typed = text.trim();
    if (!this.canEdit() || typed.length < GOOGLE_MIN) {
      this.google.set([]);
      this.googleBusy.set(false);
      return;
    }
    this.googleBusy.set(true);
    this.debounce = setTimeout(() => void this.searchGoogle(typed), GOOGLE_PAUSE_MS);
  }

  private async searchGoogle(text: string): Promise<void> {
    const trip = this.trip();
    if (!trip) return;
    try {
      const results = await this.places.autocomplete({
        input: text,
        sessionToken: this.session,
        country: trip.destination,
        near: this.near(),
      });
      // Ignore a late reply to an older search
      if (text === this.typed()) this.google.set(results);
    } catch (err) {
      if (text === this.typed()) this.googleError.set(apiErrorMessage(err));
    } finally {
      if (text === this.typed()) this.googleBusy.set(false);
    }
  }

  /** Google's full search for the current text (up to 20). */
  protected async loadMore(): Promise<void> {
    const trip = this.trip();
    const text = this.typed();
    if (!trip || this.moreBusy() || text.length < GOOGLE_MIN) return;
    this.moreBusy.set(true);
    this.moreError.set(null);
    try {
      const hits = await this.places.search({
        query: text,
        country: trip.destination,
        near: this.near(),
      });
      if (text === this.typed()) this.moreRaw.set(hits);
    } catch (err) {
      if (text === this.typed()) this.moreError.set(apiErrorMessage(err));
    } finally {
      if (text === this.typed()) this.moreBusy.set(false);
    }
  }

  /** Quick-search place: get the exact place (ends the Google session), then open Add a pin. */
  protected async pinIt(suggestion: PlaceSuggestion): Promise<void> {
    if (this.opening()) return;
    this.opening.set(suggestion.placeId);
    this.googleError.set(null);
    try {
      const place = await this.places.details(suggestion.placeId, this.session);
      this.session = newSession();
      await this.openAddPin({ suggestion, place });
    } catch (err) {
      this.googleError.set(apiErrorMessage(err));
    } finally {
      this.opening.set(null);
    }
  }

  /** Full-search place: it already has its position, so no second Google call. */
  protected async pinHit(hit: PlaceSearchHit): Promise<void> {
    if (this.opening()) return;
    this.opening.set(hit.placeId);
    try {
      await this.openAddPin({
        suggestion: {
          placeId: hit.placeId,
          name: hit.name,
          secondary: hit.address,
          types: hit.types,
        },
        place: {
          placeId: hit.placeId,
          address: hit.address,
          location: hit.location,
          types: hit.types,
        },
      });
    } finally {
      this.opening.set(null);
    }
  }

  private async openAddPin(pick: PlacePick): Promise<void> {
    await this.router.navigate(['/trips', this.id(), 'pins', 'new'], { state: { pick } });
  }

  protected memberName(userId: string): string {
    if (userId === this.meService.me()?.id) return 'you';
    return this.trip()?.members.find((m) => m.userId === userId)?.name ?? 'a former member';
  }
}
