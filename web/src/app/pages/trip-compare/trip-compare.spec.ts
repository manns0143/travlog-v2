import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { Pin, RouteRequest, RouteResult } from '@travlog/shared';
import { DirectionsService } from '../../core/directions.service';
import { ItineraryService } from '../../core/itinerary.service';
import {
  MyLocationService,
  type MyLocationStatus,
  type MyPosition,
} from '../../core/maps/my-location.service';
import { PinsService } from '../../core/pins.service';
import { TripsService } from '../../core/trips.service';
import { baseTrip, makeStop } from '../../../testing/fixtures';
import { TripComparePage } from './trip-compare';

const stops = [
  makeStop({
    id: 'hotel',
    name: 'Old Quarter Hotel',
    kind: 'hotel',
    order: 0,
    location: { lat: 21.034, lng: 105.85 },
  }),
  makeStop({
    id: 'temple',
    name: 'Temple of Literature',
    order: 1,
    location: { lat: 21.0293, lng: 105.8355 },
  }),
  makeStop({
    id: 'halong',
    name: 'Ha Long Bay',
    order: 2,
    location: { lat: 20.9101, lng: 107.1839 },
  }),
];

const pins: Pin[] = [
  {
    id: 'pin-cafe',
    tripId: 'trip-1',
    name: 'Cong Caphe',
    note: null,
    category: 'food',
    placeId: null,
    address: null,
    location: { lat: 21.0331, lng: 105.8456 },
    createdBy: 'user-1',
    createdAt: '',
    updatedAt: '',
  },
];

const SECONDS = { walk: 1700, drive: 600, driveTraffic: 540, motorbike: 420 };

async function open(url = '/trips/trip-1/compare?day=2026-11-07&to=temple') {
  localStorage.clear();
  const directions = {
    route: vi.fn(async ({ mode }: RouteRequest): Promise<RouteResult> => ({
      mode,
      distanceMeters: 2100,
      durationSeconds: SECONDS[mode],
      polyline: null,
    })),
  };
  const myLocation = {
    position: signal<MyPosition | null>(null),
    status: signal<MyLocationStatus>('off'),
    error: signal<string | null>(null),
    start: vi.fn(),
    stop: vi.fn(),
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter(
        [{ path: 'trips/:id/compare', component: TripComparePage }],
        withComponentInputBinding(),
      ),
      { provide: TripsService, useValue: { get: async () => baseTrip } },
      { provide: ItineraryService, useValue: { list: async () => stops } },
      { provide: PinsService, useValue: { list: async () => pins } },
      { provide: DirectionsService, useValue: directions },
      { provide: MyLocationService, useValue: myLocation },
    ],
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url, TripComparePage);
  const el = () => harness.routeNativeElement!;
  const until = (check: (page: HTMLElement) => void) =>
    vi.waitFor(() => {
      harness.detectChanges();
      check(el());
    });
  return { directions, myLocation, el, until };
}

const cards = (page: HTMLElement) => [...page.querySelectorAll<HTMLElement>('.card')];

function pickIn(card: HTMLElement, end: 'From' | 'To', value: string) {
  const select = card.querySelector<HTMLSelectElement>(`select[aria-label="${end}"]`)!;
  select.value = value;
  select.dispatchEvent(new Event('change'));
}

describe('TripComparePage', () => {
  it('starts from the day’s hotel and compares walking and car by itself', async () => {
    const { directions, until } = await open();
    await until((page) => {
      expect(cards(page)).toHaveLength(1);
      expect(page.textContent).toContain('28 min'); // walk
      expect(page.textContent).toContain('9 min'); // car with traffic
    });

    const modes = directions.route.mock.calls.map(([body]) => body.mode).sort();
    expect(modes).toEqual(['driveTraffic', 'walk']);
    expect(directions.route.mock.calls[0]![0].from).toEqual(stops[0]!.location); // the hotel
  });

  it('checks motorbike only when asked, and marks the fastest', async () => {
    const { directions, el, until } = await open();
    await until((page) => expect(page.querySelector('.check-bike')).not.toBeNull());
    expect(directions.route).toHaveBeenCalledTimes(2);

    el().querySelector<HTMLButtonElement>('.check-bike')!.click();
    await until((page) => expect(page.textContent).toContain('7 min'));
    expect(directions.route).toHaveBeenCalledTimes(3);

    const fastestRow = el().querySelector('.fastest')?.closest('.mode');
    expect(fastestRow?.textContent).toContain('Motorbike');
  });

  it('offers pins as places too', async () => {
    const { directions, el, until } = await open(
      '/trips/trip-1/compare?day=2026-11-07&to=pin-cafe',
    );
    await until((page) => expect(page.textContent).toContain('28 min'));
    expect(el().querySelector('optgroup[label="Pins"]')?.textContent).toContain('Pin · Cong Caphe');
    expect(directions.route.mock.calls[0]![0].to).toEqual(pins[0]!.location);
  });

  it('adds routes that start from the last chosen From, and keeps them on this device', async () => {
    const { el, until } = await open();
    await until((page) => expect(page.textContent).toContain('28 min'));

    pickIn(cards(el())[0]!, 'From', 'pin:pin-cafe');
    el().querySelector<HTMLButtonElement>('.add-route')!.click();
    await until((page) => expect(cards(page)).toHaveLength(2));

    const second = cards(el())[1]!;
    expect(second.querySelector<HTMLSelectElement>('select[aria-label="From"]')!.value).toBe(
      'pin:pin-cafe',
    );

    pickIn(second, 'To', 'stop:hotel');
    await until((page) => expect(cards(page)[1]!.textContent).toContain('Walk'));

    const saved = JSON.parse(localStorage.getItem('travlog.compare.trip-1')!);
    expect(saved).toHaveLength(2);
    expect(saved[1].from.key).toBe('pin:pin-cafe');
    expect(saved[1].to.key).toBe('stop:hotel');
  });

  it('skips walking when it’s too far, and waits for My Location', async () => {
    const { directions, myLocation, el, until } = await open(
      '/trips/trip-1/compare?day=2026-11-07&to=halong',
    );
    await until((page) => expect(page.textContent).toContain('Too far to walk'));
    expect(directions.route.mock.calls.map(([body]) => body.mode)).toEqual(['driveTraffic']);

    pickIn(cards(el())[0]!, 'From', 'me');
    await until((page) => expect(page.textContent).toContain('Finding your location'));
    expect(myLocation.start).toHaveBeenCalled();

    // About 11 km from Ha Long: close enough to walk
    myLocation.position.set({ lat: 20.95, lng: 107.08, accuracy: 10 });
    await until(() =>
      expect(
        directions.route.mock.calls.some(
          ([body]) => body.mode === 'walk' && body.from.lat === 20.95,
        ),
      ).toBe(true),
    );
  });
});
