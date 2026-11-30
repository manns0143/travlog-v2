/// <reference types="google.maps" />
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import type { MapKeyResponse } from '@travlog/shared';
import { environment } from '../../../environments/environment';

export interface MapsLibs {
  maps: google.maps.MapsLibrary;
  geometry: google.maps.GeometryLibrary;
}

const CALLBACK = '__travlogMapsReady';

function injectScript(key: string): Promise<void> {
  if (typeof google !== 'undefined' && typeof google.maps?.importLibrary === 'function') {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    (window as unknown as Record<string, () => void>)[CALLBACK] = () => resolve();
    const script = document.createElement('script');
    script.src =
      'https://maps.googleapis.com/maps/api/js' +
      `?key=${encodeURIComponent(key)}&v=weekly&loading=async&callback=${CALLBACK}`;
    script.async = true;
    script.onerror = () => reject(new Error('Google Maps failed to load'));
    document.head.appendChild(script);
  });
}

/** Loads Google Maps once per app session; every map shares it. */
@Injectable({ providedIn: 'root' })
export class MapLoaderService {
  private readonly http = inject(HttpClient);
  private loading: Promise<MapsLibs> | null = null;

  load(): Promise<MapsLibs> {
    this.loading ??= this.loadOnce().catch((err: unknown) => {
      this.loading = null; // let the next attempt try again
      throw err;
    });
    return this.loading;
  }

  private async loadOnce(): Promise<MapsLibs> {
    // Counts as one map load against the limits, like v1
    const { key } = await firstValueFrom(
      this.http.get<MapKeyResponse>(`${environment.apiUrl}/maps/key`),
    );
    await injectScript(key);
    const [maps, geometry] = await Promise.all([
      google.maps.importLibrary('maps') as Promise<google.maps.MapsLibrary>,
      google.maps.importLibrary('geometry') as Promise<google.maps.GeometryLibrary>,
    ]);
    return { maps, geometry };
  }
}
