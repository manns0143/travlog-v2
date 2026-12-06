import type { Pin, PinCategory, Stop, StopKind } from '@travlog/shared';

/** A stop's kind, shown with the pin colours (destinations look like sights). */
const KIND_TO_CATEGORY: Record<StopKind, PinCategory> = {
  destination: 'sight',
  food: 'food',
  shop: 'shop',
  hotel: 'hotel',
};

export interface TripPlaces {
  tripId: string;
  stops: Stop[];
  pins: Pin[];
}

export interface CountryPlaces {
  /** Everything to draw, shaped like pins so the map's pin layer can show it. */
  items: Pin[];
  /** Where tapping each item goes. */
  targets: Map<string, { path: string[]; day?: string }>;
}

/** Every stop and pin of the given trips, as one list for the map. */
export function placesOnMap(trips: TripPlaces[]): CountryPlaces {
  const items: Pin[] = [];
  const targets = new Map<string, { path: string[]; day?: string }>();

  for (const { tripId, stops, pins } of trips) {
    for (const stop of stops) {
      const id = `stop:${stop.id}`;
      items.push({
        id,
        tripId,
        name: stop.name,
        note: stop.note,
        category: KIND_TO_CATEGORY[stop.kind],
        placeId: stop.placeId,
        address: stop.address,
        location: stop.location,
        createdBy: stop.createdBy,
        createdAt: stop.createdAt,
        updatedAt: stop.updatedAt,
      });
      targets.set(id, { path: ['/trips', tripId], day: stop.date ?? 'ideas' });
    }
    for (const pin of pins) {
      const id = `pin:${pin.id}`;
      items.push({ ...pin, id });
      targets.set(id, { path: ['/trips', tripId, 'pins', pin.id] });
    }
  }
  return { items, targets };
}
