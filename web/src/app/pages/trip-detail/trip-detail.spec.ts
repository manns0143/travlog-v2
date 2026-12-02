import { Component, input, output, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, RouterLink, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { DayLines, Pin, Stop, Trip, TripLiveEvent, TripLiveMessage } from '@travlog/shared';
import { todayIso } from '../../core/dates';
import { ItineraryService } from '../../core/itinerary.service';
import { LiveService, type LiveStatus, type TripWatcher } from '../../core/live/live.service';
import { MeService } from '../../core/me.service';
import { PinsService } from '../../core/pins.service';
import { SharingService } from '../../core/sharing.service';
import { ToastService } from '../../core/toast.service';
import { TripsService } from '../../core/trips.service';
import { baseMe, baseTrip, makeStop } from '../../../testing/fixtures';
import { TripDetailPage } from './trip-detail';

/** Stands in for the real Google map: same inputs and outputs, draws nothing. */
@Component({ selector: 'tl-trip-map', template: '' })
class FakeTripMap {
  readonly stops = input<Stop[]>([]);
  readonly lines = input<DayLines | null>(null);
  readonly selectedId = input<string | null>(null);
  readonly pins = input<Pin[]>([]);
  readonly showPins = input(true);
  readonly selectedPinId = input<string | null>(null);
  readonly padding = input<unknown>(null);
  readonly stopSelected = output<string>();
  readonly pinSelected = output<string>();
}

function inDays(n: number): string {
  const date = new Date();
  date.setDate(date.getDate() + n);
  return todayIso(date);
}

async function open(trip: Trip, stops: Stop[], url = `/trips/${trip.id}`) {
  const lines = vi.fn(async (_tripId: string, date: string): Promise<DayLines> => ({
    date,
    segments: [],
  }));

  // Fake live connection: remembers the page's watcher so tests can send it events
  let watcher: TripWatcher | null = null;
  const live = {
    status: signal<LiveStatus>('live'),
    watchTrip: vi.fn((_tripId: string, w: TripWatcher) => {
      watcher = w;
      return () => {};
    }),
  };

  TestBed.configureTestingModule({
    providers: [
      provideRouter(
        [{ path: 'trips/:id', component: TripDetailPage }],
        withComponentInputBinding(),
      ),
      { provide: TripsService, useValue: { get: async () => trip } },
      { provide: ItineraryService, useValue: { list: async () => stops, lines } },
      { provide: PinsService, useValue: { list: async () => [] } },
      { provide: SharingService, useValue: {} },
      { provide: MeService, useValue: { me: signal(baseMe) } },
      { provide: LiveService, useValue: live },
    ],
  });
  TestBed.overrideComponent(TripDetailPage, { set: { imports: [RouterLink, FakeTripMap] } });

  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url, TripDetailPage);

  const until = (check: (el: HTMLElement) => void) =>
    vi.waitFor(() => {
      harness.detectChanges();
      check(harness.routeNativeElement!);
    });

  /** Pretend a live event arrived. */
  const send = async (event: TripLiveEvent, byUserId = 'user-2', byName = 'Bob Smith') => {
    await vi.waitFor(() => expect(watcher).not.toBeNull());
    watcher!.onEvent({
      ...event,
      tripId: trip.id,
      by: { userId: byUserId, name: byName },
      at: '2026-11-30T10:00:00.000Z',
    } as TripLiveMessage);
  };
  const loseAccess = async () => {
    await vi.waitFor(() => expect(watcher).not.toBeNull());
    watcher!.onAccessLost();
  };

  return { harness, lines, until, send, loseAccess, toast: TestBed.inject(ToastService) };
}

const heading = (el: HTMLElement) => el.querySelector('.day-head h2')?.textContent?.trim();

describe('TripDetailPage', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn(); // the test browser doesn't have it
  });

  it('opens on today’s day while the trip is on', async () => {
    const { until } = await open({ ...baseTrip, startDate: inDays(-1), endDate: inDays(1) }, []);
    await until((el) => expect(heading(el)).toBe('Day 2'));
  });

  it('opens on day 1 before the trip', async () => {
    const { until } = await open({ ...baseTrip, startDate: inDays(5), endDate: inDays(7) }, []);
    await until((el) => expect(heading(el)).toBe('Day 1'));
  });

  it('opens on the last day after the trip', async () => {
    const { until } = await open({ ...baseTrip, startDate: inDays(-10), endDate: inDays(-8) }, []);
    await until((el) => expect(heading(el)).toBe('Day 3'));
  });

  it('follows ?day=, and lists stops without a day under Ideas', async () => {
    const stops = [
      makeStop({ id: 'a', date: '2026-11-09', name: 'Tam Coc' }),
      makeStop({ id: 'b', date: null, name: 'Sapa (maybe)' }),
    ];
    const { harness, until } = await open(baseTrip, stops, '/trips/trip-1?day=2026-11-09');
    await until((el) => {
      expect(heading(el)).toBe('Day 3');
      expect(el.textContent).toContain('Tam Coc');
    });

    await harness.navigateByUrl('/trips/trip-1?day=ideas');
    await until((el) => {
      expect(heading(el)).toBe('Ideas');
      expect(el.textContent).toContain('Sapa (maybe)');
      expect(el.textContent).not.toContain('Tam Coc');
    });
  });

  it('numbers the day’s stops, shows hotels with a bed, and loads that day’s lines', async () => {
    const stops = [
      makeStop({ id: 'h', kind: 'hotel', order: 0 }),
      makeStop({ id: 'a', order: 1 }),
      makeStop({ id: 'b', order: 2 }),
    ];
    const { lines, until } = await open(baseTrip, stops, '/trips/trip-1?day=2026-11-07');
    await until((el) => {
      const badges = [...el.querySelectorAll('.stops .badge')].map((b) => b.textContent?.trim());
      expect(badges).toEqual(['', '1', '2']);
    });
    expect(lines).toHaveBeenCalledWith('trip-1', '2026-11-07');
  });

  /* ---------- Live ---------- */

  it('shows a friend’s new stop live, toasts it, and redraws the day', async () => {
    const { lines, until, send, toast } = await open(baseTrip, [], '/trips/trip-1?day=2026-11-07');
    await until((el) => expect(el.textContent).toContain('No stops for this day yet'));

    await send({ type: 'stop.upserted', stop: makeStop({ id: 'new', name: 'Pho Gia Truyen' }) });

    await until((el) => expect(el.textContent).toContain('Pho Gia Truyen'));
    expect(toast.message()).toBe('Bob added Pho Gia Truyen');
    await vi.waitFor(() => expect(lines).toHaveBeenCalledTimes(2)); // the day's lines re-fetched
  });

  it('keeps my role when the trip is renamed live', async () => {
    const { until, send } = await open(baseTrip, []);
    await until((el) => expect(el.textContent).toContain('Vietnam 2026'));

    const { myRole: _myRole, ...details } = baseTrip;
    await send({ type: 'trip.updated', trip: { ...details, name: 'Vietnam 🌴' } });

    await until((el) => {
      expect(el.querySelector('.title')?.textContent).toContain('Vietnam 🌴');
      const buttons = [...el.querySelectorAll('.float-button')].map((b) => b.textContent?.trim());
      expect(buttons).toContain('Edit'); // still the owner
    });
  });

  it('goes back to Trips with a message when access is lost', async () => {
    const { harness, until, loseAccess, toast } = await open(baseTrip, []);
    await until((el) => expect(el.textContent).toContain('Vietnam 2026'));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    await loseAccess();

    expect(toast.message()).toBe('You no longer have access to this trip.');
    expect(navigate).toHaveBeenCalledWith('/', { replaceUrl: true });
    harness.detectChanges();
  });

  it('does not toast my own changes', async () => {
    const { until, send, toast } = await open(baseTrip, [], '/trips/trip-1?day=2026-11-07');
    await until((el) => expect(el.textContent).toContain('No stops for this day yet'));

    await send(
      { type: 'stop.upserted', stop: makeStop({ id: 'mine', name: 'My stop' }) },
      baseMe.id,
      'Mann',
    );

    await until((el) => expect(el.textContent).toContain('My stop'));
    expect(toast.message()).toBeNull();
  });
});

describe('TripDetailPage · live pins', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });

  const pho = {
    id: 'pin-1',
    tripId: 'trip-1',
    name: 'Pho Gia Truyen',
    note: null,
    category: 'food' as const,
    placeId: null,
    address: null,
    location: { lat: 21.03, lng: 105.85 },
    createdBy: 'user-2',
    createdAt: '',
    updatedAt: '',
  };

  it('shows a friend’s new pin live and toasts it', async () => {
    const { until, send, toast } = await open(baseTrip, []);
    await until((el) => expect(el.textContent).toContain('No pins yet'));

    await send({ type: 'pin.upserted', pin: pho });

    await until((el) => expect(el.textContent).toContain('Pho Gia Truyen'));
    expect(toast.message()).toBe('Bob pinned Pho Gia Truyen');
  });

  it('removes a pin a friend deleted', async () => {
    const { until, send } = await open(baseTrip, []);
    await send({ type: 'pin.upserted', pin: pho });
    await until((el) => expect(el.textContent).toContain('Pho Gia Truyen'));

    await send({ type: 'pin.deleted', pinId: 'pin-1' });
    await until((el) => {
      expect(el.textContent).not.toContain('Pho Gia Truyen');
      expect(el.textContent).toContain('No pins yet');
    });
  });
});
