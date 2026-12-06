import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { TripSummary } from '@travlog/shared';
import { apiErrorMessage } from '../../core/api-error';
import { flagEmoji } from '../../core/countries';
import { describeDates, todayIso, tripTiming } from '../../core/dates';
import { MeService } from '../../core/me.service';
import { roleLabel } from '../../core/roles';
import { TripsService } from '../../core/trips.service';
import { InstallBanner } from '../../components/install-banner/install-banner';
import { Globe } from '../../components/globe/globe';
import { summariseTrips } from '../../core/globe/globe-data';

interface TripGroup {
  title: string;
  trips: TripSummary[];
}

@Component({
  selector: 'tl-trips',
  imports: [RouterLink, InstallBanner, Globe],
  templateUrl: './trips.html',
  styleUrl: './trips.scss',
})
export class TripsPage implements OnInit {
  private readonly tripsService = inject(TripsService);

  protected readonly me = inject(MeService).me;
  protected readonly trips = signal<TripSummary[] | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly flag = flagEmoji;
  protected readonly describeDates = describeDates;
  protected readonly roleLabel = roleLabel;

  protected readonly initial = computed(() => this.me()?.name.charAt(0).toUpperCase() ?? '?');

  private readonly router = inject(Router);

  /** Visited countries and the next trip, for the globe */
  protected readonly globe = computed(() => summariseTrips(this.trips() ?? []));

  protected openCountry(code: string): void {
    void this.router.navigate(['/countries', code]);
  }

  protected readonly groups = computed<TripGroup[]>(() => {
    const all = this.trips() ?? [];
    const today = todayIso();
    const timing = (t: TripSummary) => tripTiming(t, today);

    const soon = all
      .filter((t) => timing(t) === 'now' || timing(t) === 'upcoming')
      .sort((a, b) => (a.startDate ?? '').localeCompare(b.startDate ?? '')); // soonest first

    return [
      { title: 'Now & upcoming', trips: soon },
      { title: 'Past', trips: all.filter((t) => timing(t) === 'past') }, // API: newest first
      { title: 'Places I’ve been', trips: all.filter((t) => timing(t) === 'undated') },
    ].filter((group) => group.trips.length > 0);
  });

  protected isNow(trip: TripSummary): boolean {
    return tripTiming(trip) === 'now';
  }

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.error.set(null);
    try {
      this.trips.set(await this.tripsService.list());
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    }
  }
}
