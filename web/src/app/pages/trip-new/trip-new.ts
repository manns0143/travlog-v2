import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TripForm, type TripFormValue } from '../../components/trip-form/trip-form';
import { apiErrorMessage } from '../../core/api-error';
import { MeService } from '../../core/me.service';
import { TripsService } from '../../core/trips.service';

@Component({
  selector: 'tl-trip-new',
  imports: [RouterLink, TripForm],
  templateUrl: './trip-new.html',
})
export class TripNewPage {
  private readonly trips = inject(TripsService);
  private readonly router = inject(Router);

  protected readonly me = inject(MeService).me;
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async create(value: TripFormValue): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      const trip = await this.trips.create(value);
      // replaceUrl: Back from the new trip goes to the list, not to this form
      await this.router.navigate(['/trips', trip.id], { replaceUrl: true });
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }
}
