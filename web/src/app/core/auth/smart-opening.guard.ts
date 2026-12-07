import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { pickOpeningTrip } from '../trip-opening';
import { TripsService } from '../trips.service';

/**
 * On the Trips page, but ONLY when the app has just opened: go straight to the trip
 * that's on now (or starts within 14 days). Later visits to Trips (‹ Trips) stay there.
 */
export const smartOpening: CanActivateFn = async () => {
  const router = inject(Router);
  if (router.navigated) return true; // not the first page of this visit

  try {
    const trip = pickOpeningTrip(await inject(TripsService).list());
    return trip ? router.createUrlTree(['/trips', trip.id]) : true;
  } catch {
    return true; // never block opening the app
  }
};
