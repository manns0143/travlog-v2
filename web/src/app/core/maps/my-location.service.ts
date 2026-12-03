import { DestroyRef, Injectable, InjectionToken, inject, signal } from '@angular/core';

/** The browser's location API (null where there's none). A token, so tests can fake it. */
export const GEOLOCATION = new InjectionToken<Geolocation | null>('GEOLOCATION', {
  providedIn: 'root',
  factory: () => (typeof navigator !== 'undefined' && navigator.geolocation) || null,
});

export interface MyPosition {
  lat: number;
  lng: number;
  /** Metres: the radius of the pale circle */
  accuracy: number;
}

export type MyLocationStatus = 'off' | 'finding' | 'on';

/** "Where am I", only while someone asked for it, and only while the app is on screen (as v1). */
@Injectable({ providedIn: 'root' })
export class MyLocationService {
  private readonly geo = inject(GEOLOCATION);

  readonly position = signal<MyPosition | null>(null);
  readonly status = signal<MyLocationStatus>('off');
  /** A message for the person, set when finding them failed. */
  readonly error = signal<string | null>(null);

  private watchId: number | null = null;
  private wanted = false;

  constructor() {
    // GPS is a big battery drain: pause in the background, resume on return
    const onVisibility = () => {
      if (document.hidden) this.clearWatch();
      else if (this.wanted) this.watch();
    };
    document.addEventListener('visibilitychange', onVisibility);
    inject(DestroyRef).onDestroy(() =>
      document.removeEventListener('visibilitychange', onVisibility),
    );
  }

  start(): void {
    this.error.set(null);
    if (!this.geo) {
      this.error.set('Location isn’t available on this device.');
      return;
    }
    this.wanted = true;
    if (this.status() === 'off') this.status.set('finding');
    this.watch();
  }

  stop(): void {
    this.wanted = false;
    this.clearWatch();
    this.position.set(null);
    this.status.set('off');
  }

  private watch(): void {
    if (this.watchId !== null || !this.geo) return;
    this.watchId = this.geo.watchPosition(
      (p) => {
        this.position.set({
          lat: p.coords.latitude,
          lng: p.coords.longitude,
          accuracy: p.coords.accuracy,
        });
        this.status.set('on');
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          this.stop();
          this.error.set('Location is blocked. Allow it for this site in your browser settings.');
        } else if (!this.position()) {
          // A slow or lost fix only matters if we never had one
          this.stop();
          this.error.set('Couldn’t find your location.');
        }
      },
      { enableHighAccuracy: true, maximumAge: 15_000, timeout: 30_000 },
    );
  }

  private clearWatch(): void {
    if (this.watchId !== null) {
      this.geo?.clearWatch(this.watchId);
      this.watchId = null;
    }
  }
}
