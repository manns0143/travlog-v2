import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { countryName, type CountryCode, type Trip } from '@travlog/shared';
import { apiErrorMessage, isNotFound } from '../../core/api-error';
import { flagEmoji } from '../../core/countries';
import { describeDates, tripTiming } from '../../core/dates';
import { roleLabel } from '../../core/roles';
import { TripsService } from '../../core/trips.service';

type PageState =
  | { kind: 'loading' }
  | { kind: 'not-found' }
  | { kind: 'error'; message: string }
  | { kind: 'ok'; trip: Trip };

@Component({
  selector: 'tl-trip-detail',
  imports: [RouterLink],
  templateUrl: './trip-detail.html',
  styleUrl: './trip-detail.scss',
})
export class TripDetailPage implements OnInit {
  /** From the URL /trips/:id */
  readonly id = input.required<string>();

  private readonly trips = inject(TripsService);

  protected readonly state = signal<PageState>({ kind: 'loading' });
  protected readonly flag = flagEmoji;
  protected readonly countryName = (code: CountryCode) => countryName(code);
  protected readonly roleLabel = roleLabel;
  protected readonly describeDates = describeDates;

  protected readonly canEdit = computed(() => {
    const s = this.state();
    return s.kind === 'ok' && (s.trip.myRole === 'owner' || s.trip.myRole === 'editor');
  });

  protected readonly timingLabel = computed(() => {
    const s = this.state();
    if (s.kind !== 'ok') return null;
    const timing = tripTiming(s.trip);
    return timing === 'now' ? 'Happening now' : timing === 'upcoming' ? 'Upcoming' : null;
  });

  async ngOnInit(): Promise<void> {
    try {
      this.state.set({ kind: 'ok', trip: await this.trips.get(this.id()) });
    } catch (err) {
      this.state.set(
        isNotFound(err) ? { kind: 'not-found' } : { kind: 'error', message: apiErrorMessage(err) },
      );
    }
  }
}
