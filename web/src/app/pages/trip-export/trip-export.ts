import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Pin, Stop, Trip } from '@travlog/shared';
import { apiErrorMessage } from '../../core/api-error';
import { ItineraryService } from '../../core/itinerary.service';
import { PinsService } from '../../core/pins.service';
import { canShare, copyText } from '../../core/share';
import { ToastService } from '../../core/toast.service';
import { buildTripExport, tripAsText } from '../../core/trip-export';
import { TripsService } from '../../core/trips.service';

/** The whole trip as one clean page: share it as text, or print it / save it as a PDF. */
@Component({
  selector: 'tl-trip-export',
  imports: [RouterLink],
  templateUrl: './trip-export.html',
  styleUrl: './trip-export.scss',
})
export class TripExportPage implements OnInit {
  readonly id = input.required<string>();

  private readonly trips = inject(TripsService);
  private readonly itinerary = inject(ItineraryService);
  private readonly pinsService = inject(PinsService);
  private readonly toast = inject(ToastService);

  private readonly trip = signal<Trip | null>(null);
  private readonly stops = signal<Stop[]>([]);
  private readonly pins = signal<Pin[]>([]);
  protected readonly error = signal<string | null>(null);

  protected readonly canShare = canShare();

  protected readonly data = computed(() => {
    const trip = this.trip();
    return trip ? buildTripExport(trip, this.stops(), this.pins()) : null;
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
      this.error.set(apiErrorMessage(err));
    }
  }

  /** Straight from the tap (share sheets only open from a tap). */
  protected async shareText(): Promise<void> {
    const data = this.data();
    if (!data) return;
    const text = tripAsText(data);
    if (this.canShare) {
      try {
        await navigator.share({ title: data.title, text });
        return;
      } catch (err) {
        if ((err as DOMException).name === 'AbortError') return; // they closed the sheet
      }
    }
    this.toast.show((await copyText(text)) ? 'Trip copied as text' : 'Couldn’t copy. Try again.');
  }

  protected print(): void {
    window.print();
  }
}
