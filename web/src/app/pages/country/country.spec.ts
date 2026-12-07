import { Component, input, output } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { LatLng, Pin, TripSummary } from '@travlog/shared';
import { TripMap } from '../../components/trip-map/trip-map';
import { CountriesGeoService } from '../../core/globe/countries-geo.service';
import { ItineraryService } from '../../core/itinerary.service';
import { PinsService } from '../../core/pins.service';
import { TripsService } from '../../core/trips.service';
import { makeStop } from '../../../testing/fixtures';
import { CountryPage } from './country';
import { ToastService } from '../../core/toast.service';

@Component({ selector: 'tl-trip-map', template: '' })
class FakeTripMap {
  readonly pins = input<Pin[]>([]);
  readonly fitPoints = input<LatLng[] | null>(null);
  readonly pinSelected = output<string>();
}

const summary = (id: string, destination: string): TripSummary => ({
  id,
  name: id,
  origin: 'IN',
  destination: destination as TripSummary['destination'],
  startDate: '2026-11-07',
  endDate: '2026-11-13',
  myRole: 'owner',
  memberCount: 1,
});

const cafe: Pin = {
  id: 'cafe',
  tripId: 'vietnam',
  name: 'Cong Caphe',
  note: null,
  category: 'food',
  placeId: null,
  address: null,
  location: { lat: 21.03, lng: 105.84 },
  createdBy: 'user-1',
  createdAt: '',
  updatedAt: '',
};

async function open(url: string) {
  const all: TripSummary[] = [summary('vietnam', 'VN'), summary('japan', 'JP')];
  const trips = {
    list: vi.fn(async () => [...all]),
    create: vi.fn(async (body: { destination: string }) => {
      const created = { ...summary('new-trip', body.destination), startDate: null, endDate: null };
      all.push(created);
      return { ...created, members: [], createdAt: '', updatedAt: '' };
    }),
    remove: vi.fn(async (id: string) => {
      all.splice(
        all.findIndex((t) => t.id === id),
        1,
      );
    }),
  };

  const itinerary = {
    list: vi.fn(async (tripId: string) =>
      tripId === 'vietnam' ? [makeStop({ id: 'lake', name: 'Hoan Kiem Lake', tripId })] : [],
    ),
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter(
        [{ path: 'countries/:code', component: CountryPage }],
        withComponentInputBinding(),
      ),
      { provide: TripsService, useValue: trips },
      { provide: ItineraryService, useValue: itinerary },
      {
        provide: PinsService,
        useValue: { list: async (tripId: string) => (tripId === 'vietnam' ? [cafe] : []) },
      },
      { provide: CountriesGeoService, useValue: { find: async () => null } },
    ],
  });
  TestBed.overrideComponent(CountryPage, {
    remove: { imports: [TripMap] },
    add: { imports: [FakeTripMap] },
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url, CountryPage);
  const el = () => harness.routeNativeElement!;
  const until = (check: (page: HTMLElement) => void) =>
    vi.waitFor(() => {
      harness.detectChanges();
      check(el());
    });
  return { harness, itinerary, trips, el, until };
}

describe('CountryPage', () => {
  it('shows only this country’s trips, with every stop and pin on the map', async () => {
    const { harness, itinerary, el, until } = await open('/countries/VN');
    await until((page) => expect(page.textContent).toContain('1 trip · 2 places'));

    expect(el().textContent).toContain('Vietnam');
    expect(el().textContent).not.toContain('japan');
    expect(itinerary.list).toHaveBeenCalledTimes(1); // Japan's trip isn't loaded at all

    const map = harness.fixture.debugElement.query(
      (d) => d.componentInstance instanceof FakeTripMap,
    ).componentInstance as FakeTripMap;
    expect(
      map
        .pins()
        .map((p) => p.name)
        .sort(),
    ).toEqual(['Cong Caphe', 'Hoan Kiem Lake']);
    expect(map.fitPoints()).toHaveLength(2);
  });

  it('opens a stop on its day, and a pin on its own screen', async () => {
    const { harness, until } = await open('/countries/VN');
    await until((page) => expect(page.textContent).toContain('2 places'));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const map = harness.fixture.debugElement.query(
      (d) => d.componentInstance instanceof FakeTripMap,
    ).componentInstance as FakeTripMap;

    map.pinSelected.emit('stop:lake');
    expect(navigate).toHaveBeenCalledWith(['/trips', 'vietnam'], {
      queryParams: { day: '2026-11-07' },
    });

    map.pinSelected.emit('pin:cafe');
    expect(navigate).toHaveBeenCalledWith(['/trips', 'vietnam', 'pins', 'cafe'], {});
  });

  it('invites a first trip to a country you haven’t been to', async () => {
    const { until } = await open('/countries/FR');
    await until((page) => expect(page.textContent).toContain('No trips to France yet'));
  });
});

describe('CountryPage · I’ve been here', () => {
  it('adds the country with one tap, and Undo takes it away again', async () => {
    const { trips, el, until } = await open('/countries/FR');
    await until((page) => expect(page.querySelector('.been-here')).not.toBeNull());

    el().querySelector<HTMLButtonElement>('.been-here')!.click();
    await until((page) => expect(page.querySelector('.been-here')).toBeNull()); // visited now
    expect(trips.create).toHaveBeenCalledWith({ destination: 'FR' });
    expect(el().textContent).toContain('1 trip');

    const toast = TestBed.inject(ToastService);
    expect(toast.current()?.text).toBe('Added to your globe');
    toast.act(); // Undo
    await until((page) => expect(page.querySelector('.been-here')).not.toBeNull());
    expect(trips.remove).toHaveBeenCalledWith('new-trip');
  });

  it('doesn’t offer it for a country you’ve already been to', async () => {
    const { until } = await open('/countries/VN');
    await until((page) => {
      expect(page.textContent).toContain('1 trip');
      expect(page.querySelector('.been-here')).toBeNull();
    });
  });
});
