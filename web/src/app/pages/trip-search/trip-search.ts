import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Pin, Stop, Trip } from '@travlog/shared';
import { apiErrorMessage } from '../../core/api-error';
import { targetValue } from '../../core/dom';
import { ItineraryService } from '../../core/itinerary.service';
import { dayTitle, stopMeta } from '../../core/itinerary-format';
import { PIN_STYLE } from '../../core/maps/pin-style';
import { MeService } from '../../core/me.service';
import { PinsService } from '../../core/pins.service';
import { searchTrip } from '../../core/trip-search';
import { TripsService } from '../../core/trips.service';

/** Search one trip's stops and pins. Searches what's loaded: instant, and no Google calls. */
@Component({
  selector: 'tl-trip-search',
  imports: [RouterLink],
  templateUrl: './trip-search.html',
  styleUrl: './trip-search.scss',
})
export class TripSearchPage implements OnInit {
  readonly id = input.required<string>();

  private readonly trips = inject(TripsService);
  private readonly itinerary = inject(ItineraryService);
  private readonly pinsService = inject(PinsService);
  private readonly meService = inject(MeService);

  protected readonly targetValue = targetValue;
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

  protected memberName(userId: string): string {
    if (userId === this.meService.me()?.id) return 'you';
    return this.trip()?.members.find((m) => m.userId === userId)?.name ?? 'a former member';
  }
}
