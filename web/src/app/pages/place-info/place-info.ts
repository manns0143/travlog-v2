import { Component, inject, input } from '@angular/core';
import { Location } from '@angular/common';
import { Router } from '@angular/router';
import { PlaceDetails } from '../../components/place-details/place-details';

export { stars } from '../../components/place-details/place-details';

@Component({
  selector: 'tl-place-info',
  imports: [PlaceDetails],
  templateUrl: './place-info.html',
  styleUrl: './place-info.scss',
})
export class PlaceInfoPage {
  /** From /places/:placeId */
  readonly placeId = input.required<string>();
  /** From ?name= (Google's "details" tier we use doesn't include the name) */
  readonly name = input<string | undefined>();

  private readonly location = inject(Location);
  private readonly router = inject(Router);

  protected back(): void {
    // Came from inside the app: go back; opened directly: go to Trips
    if (window.history.length > 1) this.location.back();
    else void this.router.navigateByUrl('/');
  }
}
