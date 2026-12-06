import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { feature } from 'topojson-client';
import type { Feature, Geometry } from 'geojson';
import type { GeometryCollection, Topology } from 'topojson-specification';

/** One country's outline. `id` is the 2-letter code, or undefined for untaggable shapes. */
export type CountryShape = Feature<Geometry, null> & { id?: string };

/** 50m = detailed (resting globe, country page); 110m = light (while the globe is being dragged). */
export type OutlineDetail = '50m' | '110m';

/** The world's outlines, loaded once per visit (the service worker keeps the files). */
@Injectable({ providedIn: 'root' })
export class CountriesGeoService {
  private readonly http = inject(HttpClient);
  private readonly cache = new Map<OutlineDetail, Promise<CountryShape[]>>();

  load(detail: OutlineDetail = '50m'): Promise<CountryShape[]> {
    let shapes = this.cache.get(detail);
    if (!shapes) {
      shapes = firstValueFrom(this.http.get<Topology>(`geo/countries-${detail}.json`))
        .then((topology) => {
          const collection = feature(topology, topology.objects['countries'] as GeometryCollection);
          return collection.features as unknown as CountryShape[];
        })
        .catch((err: unknown) => {
          this.cache.delete(detail); // let the next visit try again
          throw err;
        });
      this.cache.set(detail, shapes);
    }
    return shapes;
  }

  /** Finds a country's outline by its code ("VN"). */
  async find(code: string): Promise<CountryShape | null> {
    return (await this.load()).find((shape) => shape.id === code) ?? null;
  }
}
