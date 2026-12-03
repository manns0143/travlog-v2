import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Location } from '@angular/common';
import { Router } from '@angular/router';
import type { PlaceInfo, PlacePhotoRef } from '@travlog/shared';
import { apiErrorMessage } from '../../core/api-error';
import { PlacesService } from '../../core/places.service';

/** Each photo costs from a 60-a-day allowance, so load a few at a time. */
const PHOTOS_PER_LOAD = 3;

interface LoadedPhoto {
  ref: PlacePhotoRef;
  url: string | null;
}

/** "★★★★½" for 4.6 */
export function stars(rating: number): string {
  const rounded = Math.round(rating * 2) / 2;
  const full = Math.floor(rounded);
  return '★'.repeat(full) + (rounded % 1 ? '½' : '');
}

@Component({
  selector: 'tl-place-info',
  templateUrl: './place-info.html',
  styleUrl: './place-info.scss',
})
export class PlaceInfoPage implements OnInit {
  /** From /places/:placeId */
  readonly placeId = input.required<string>();
  /** From ?name= (Google's "details" tier we use doesn't include the name) */
  readonly name = input<string | undefined>();

  private readonly places = inject(PlacesService);
  private readonly location = inject(Location);
  private readonly router = inject(Router);

  protected readonly info = signal<PlaceInfo | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly photos = signal<LoadedPhoto[]>([]);
  protected readonly loadingPhotos = signal(false);
  protected readonly showAllHours = signal(false);

  protected readonly stars = stars;
  protected readonly count = new Intl.NumberFormat('en-GB');

  protected readonly morePhotos = computed(() => {
    const info = this.info();
    return !!info && this.photos().length < info.photos.length;
  });

  async ngOnInit(): Promise<void> {
    try {
      this.info.set(await this.places.info(this.placeId()));
      await this.loadMorePhotos();
    } catch (err) {
      this.error.set(apiErrorMessage(err));
    }
  }

  protected async loadMorePhotos(): Promise<void> {
    const info = this.info();
    if (!info || this.loadingPhotos()) return;
    const next = info.photos.slice(this.photos().length, this.photos().length + PHOTOS_PER_LOAD);
    if (next.length === 0) return;

    this.loadingPhotos.set(true);
    // Show the frames straight away; fill each one in as its link arrives
    this.photos.update((all) => [...all, ...next.map((ref) => ({ ref, url: null }))]);
    await Promise.all(
      next.map(async (ref) => {
        try {
          const url = await this.places.photoUrl(ref.name);
          this.photos.update((all) =>
            all.map((p) => (p.ref.name === ref.name ? { ...p, url } : p)),
          );
        } catch {
          // a missing photo just stays an empty frame (often the daily limit)
        }
      }),
    );
    this.loadingPhotos.set(false);
  }

  protected back(): void {
    // Came from inside the app: go back; opened directly: go to Trips
    if (window.history.length > 1) this.location.back();
    else void this.router.navigateByUrl('/');
  }
}
