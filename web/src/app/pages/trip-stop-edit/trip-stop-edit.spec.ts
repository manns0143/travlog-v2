import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { ReorderStopsRequest } from '@travlog/shared';
import { ItineraryService } from '../../core/itinerary.service';
import { TripsService } from '../../core/trips.service';
import { baseTrip, makeStop } from '../../../testing/fixtures';
import { TripStopEditPage } from './trip-stop-edit';

const DAY = '2026-11-09';
const stops = [
  makeStop({ id: 'A', date: DAY, order: 0 }),
  makeStop({ id: 'B', date: DAY, order: 1, time: '08:00' }),
  makeStop({ id: 'C', date: DAY, order: 2 }),
];

async function open() {
  const itinerary = {
    list: async () => stops,
    reorder: vi.fn(async (_tripId: string, body: ReorderStopsRequest) =>
      body.stopIds.map((id, order) => ({ ...stops.find((s) => s.id === id)!, order })),
    ),
    update: vi.fn(async (_tripId: string, _stopId: string, _body: object) => stops[1]!),
  };

  TestBed.configureTestingModule({
    providers: [
      provideRouter(
        [{ path: 'trips/:id/stops/:stopId', component: TripStopEditPage }],
        withComponentInputBinding(),
      ),
      { provide: TripsService, useValue: { get: async () => baseTrip } },
      { provide: ItineraryService, useValue: itinerary },
    ],
  });

  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl('/trips/trip-1/stops/B', TripStopEditPage);
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

  const el = () => harness.routeNativeElement!;
  const until = (check: (el: HTMLElement) => void) =>
    vi.waitFor(() => {
      harness.detectChanges();
      check(el());
    });
  await until((page) => expect(page.textContent).toContain('2 of 3'));
  return { itinerary, navigate, el, until };
}

describe('TripStopEditPage', () => {
  it('moves a stop up and saves the day’s new order', async () => {
    const { itinerary, el, until } = await open();
    el().querySelector<HTMLButtonElement>('button[aria-label="Move up"]')!.click();

    await vi.waitFor(() =>
      expect(itinerary.reorder).toHaveBeenCalledWith('trip-1', {
        date: DAY,
        stopIds: ['B', 'A', 'C'],
      }),
    );
    await until((page) => expect(page.textContent).toContain('1 of 3'));
  });

  it('saves only the changed field and returns to the day', async () => {
    const { itinerary, navigate, el } = await open();
    const time = el().querySelector<HTMLInputElement>('input[aria-label="Time"]')!;
    time.value = '10:00';
    time.dispatchEvent(new Event('input'));

    await vi.waitFor(() => {
      const save = el().querySelector<HTMLButtonElement>('.button-primary')!;
      expect(save.disabled).toBe(false);
      save.click();
      expect(itinerary.update).toHaveBeenCalled();
    });
    expect(itinerary.update).toHaveBeenCalledWith('trip-1', 'B', { time: '10:00' });
    await vi.waitFor(() =>
      expect(navigate).toHaveBeenCalledWith(['/trips', 'trip-1'], {
        queryParams: { day: DAY },
        replaceUrl: true,
      }),
    );
  });
});
