import { Component, OnInit, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { Trip } from '@travlog/shared';
import { TripForm, type TripFormValue } from '../../components/trip-form/trip-form';
import { apiErrorMessage } from '../../core/api-error';
import { TripsService } from '../../core/trips.service';

@Component({
  selector: 'tl-trip-edit',
  imports: [RouterLink, TripForm],
  templateUrl: './trip-edit.html',
  styleUrl: './trip-edit.scss',
})
export class TripEditPage implements OnInit {
  readonly id = input.required<string>();

  private readonly trips = inject(TripsService);
  private readonly router = inject(Router);

  protected readonly trip = signal<Trip | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    try {
      this.trip.set(await this.trips.get(this.id()));
    } catch (err) {
      this.loadError.set(apiErrorMessage(err));
    }
  }

  protected async save(value: TripFormValue): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.trips.update(this.id(), value);
      await this.router.navigate(['/trips', this.id()], { replaceUrl: true });
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }

  protected async remove(): Promise<void> {
    const trip = this.trip();
    if (!trip || !confirm(`Delete “${trip.name}” for everyone? This can’t be undone.`)) return;
    this.busy.set(true);
    try {
      await this.trips.remove(trip.id);
      await this.router.navigateByUrl('/', { replaceUrl: true });
    } catch (err) {
      this.error.set(apiErrorMessage(err));
      this.busy.set(false);
    }
  }
}
