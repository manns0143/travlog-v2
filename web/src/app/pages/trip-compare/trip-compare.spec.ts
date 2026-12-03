import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { RouteRequest, RouteResult } from '@travlog/shared';
import { DirectionsService } from '../../core/directions.service';
import { ItineraryService } from '../../core/itinerary.service';
import { TripsService } from '../../core/trips.service';
import { baseTrip, makeStop } from '../../../testing/fixtures';
import { TripComparePage } from './trip-compare';

const stops = [
  makeStop({ id: 'hotel', name: 'Old Quarter Hotel', kind: 'hotel', order: 0 }),
  makeStop({
    id: 'temple',
    name: 'Temple of Literature',
    order: 1,
    location: { lat: 21.0293, lng: 105.8355 },
  }),
];

const SECONDS = { walk: 1700, drive: 600, driveTraffic: 540, motorbike: 420 };

async function open() {
  const directions = {
    route: vi.fn(async ({ mode }: RouteRequest): Promise<RouteResult> => ({
      mode,
      distanceMeters: 2100,
      durationSeconds: SECONDS[mode],
      polyline: null,
    })),
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter(
        [{ path: 'trips/:id/compare', component: TripComparePage }],
        withComponentInputBinding(),
      ),
      { provide: TripsService, useValue: { get: async () => baseTrip } },
      { provide: ItineraryService, useValue: { list: async () => stops } },
      { provide: DirectionsService, useValue: directions },
    ],
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl('/trips/trip-1/compare?day=2026-11-07&to=temple', TripComparePage);
  const el = () => harness.routeNativeElement!;
  const until = (check: (page: HTMLElement) => void) =>
    vi.waitFor(() => {
      harness.detectChanges();
      check(el());
    });
  return { directions, el, until };
}

describe('TripComparePage', () => {
  it('starts from the day’s hotel and compares walking and car by itself', async () => {
    const { directions, until } = await open();
    await until((page) => {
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
});
