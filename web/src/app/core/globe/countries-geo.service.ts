import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { feature } from 'topojson-client';
import type { Feature, Geometry } from 'geojson';
import type { GeometryCollection, Topology } from 'topojson-specification';

/** One country's outline. `id` is the 2-letter code, or undefined for untaggable shapes. */
export type CountryShape = Feature<Geometry, null> & { id?: string };

/** The world's outlines, loaded once per visit (the service worker keeps the file). */
@Injectable({ providedIn: 'root' })
export class CountriesGeoService {
  private readonly http = inject(HttpClient);
  private shapes: Promise<CountryShape[]> | null = null;

  load(): Promise<CountryShape[]> {
    this.shapes ??= firstValueFrom(this.http.get<Topology>('geo/countries-50m.json'))
      .then((topology) => {
        const collection = feature(topology, topology.objects['countries'] as GeometryCollection);
        return collection.features as unknown as CountryShape[];
      })
      .catch((err: unknown) => {
        this.shapes = null; // let the next visit try again
        throw err;
      });
    return this.shapes;
  }

  /** Finds a country's outline by its code ("VN"). */
  async find(code: string): Promise<CountryShape | null> {
    return (await this.load()).find((shape) => shape.id === code) ?? null;
  }
}
