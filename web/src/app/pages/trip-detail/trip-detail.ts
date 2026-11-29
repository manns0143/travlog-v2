import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { countryName, type CountryCode, type Trip } from '@travlog/shared';
import { apiErrorMessage, isNotFound } from '../../core/api-error';
import { flagEmoji } from '../../core/countries';
import { describeDates, tripTiming } from '../../core/dates';
import { MeService } from '../../core/me.service';
import { roleLabel } from '../../core/roles';
import { SharingService } from '../../core/sharing.service';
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
  private readonly sharing = inject(SharingService);
  private readonly meService = inject(MeService);
  private readonly router = inject(Router);

  protected readonly state = signal<PageState>({ kind: 'loading' });
  protected readonly leaveError = signal<string | null>(null);
  protected readonly flag = flagEmoji;
  protected readonly countryName = (code: CountryCode) => countryName(code);
  protected readonly roleLabel = roleLabel;
  protected readonly describeDates = describeDates;

  protected readonly myRole = computed(() => {
    const s = this.state();
    return s.kind === 'ok' ? s.trip.myRole : null;
  });

  protected readonly canEdit = computed(
    () => this.myRole() === 'owner' || this.myRole() === 'editor',
  );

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

  protected async leave(): Promise<void> {
    const s = this.state();
    const me = this.meService.me();
    if (s.kind !== 'ok' || !me) return;
    if (!confirm(`Leave “${s.trip.name}”? You’ll need a new invite to rejoin.`)) return;

    this.leaveError.set(null);
    try {
      await this.sharing.removeMember(s.trip.id, me.id);
      await this.router.navigateByUrl('/', { replaceUrl: true });
    } catch (err) {
      this.leaveError.set(apiErrorMessage(err));
    }
  }
}
