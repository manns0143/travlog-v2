import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { Pin } from '@travlog/shared';
import { ItineraryService } from '../../core/itinerary.service';
import { MeService } from '../../core/me.service';
import { PinsService } from '../../core/pins.service';
import { PlacesService } from '../../core/places.service';
import { TripsService } from '../../core/trips.service';
import { baseMe, baseTrip, makeStop } from '../../../testing/fixtures';
import { TripSearchPage } from './trip-search';

const pin = (
  id: string,
  name: string,
  createdAt: string,
  note: string | null = null,
  placeId: string | null = null,
): Pin => ({
  id,
  tripId: 'trip-1',
  name,
  note,
  category: 'food',
  placeId,
  address: null,
  location: { lat: 21.03, lng: 105.85 },
  createdBy: 'user-1',
  createdAt,
  updatedAt: createdAt,
});

const pins = [
  pin('p1', 'Cong Caphe', '2026-11-01T00:00:00.000Z', null, 'g-saved'),
  pin('p2', 'Bun Cha Huong Lien', '2026-11-02T00:00:00.000Z', 'Obama ate here'),
];
const stops = [
  makeStop({ id: 's1', name: 'Phở Thìn' }),
  makeStop({ id: 's2', name: 'Hoan Kiem Lake' }),
];

async function open() {
  // Google only knows places starting with "banh"; one of them is already a pin.
  const autocomplete = vi.fn(async (body: { input: string; sessionToken: string }) =>
    body.input.startsWith('banh')
      ? [
          {
            placeId: 'g-new',
            name: 'Banh Mi 25',
            secondary: 'Hang Ca, Hanoi',
            types: ['restaurant'],
          },
          { placeId: 'g-saved', name: 'Cong Caphe', secondary: 'Hanoi', types: ['cafe'] },
        ]
      : [],
  );
  const details = vi.fn(async (placeId: string, _session: string) => ({
    placeId,
    location: { lat: 21.03, lng: 105.85 },
    address: 'Hang Ca, Hanoi',
    types: ['restaurant'],
  }));

  TestBed.configureTestingModule({
    providers: [
      provideRouter(
        [{ path: 'trips/:id/search', component: TripSearchPage }],
        withComponentInputBinding(),
      ),
      { provide: TripsService, useValue: { get: async () => baseTrip } },
      { provide: ItineraryService, useValue: { list: async () => stops } },
      { provide: PinsService, useValue: { list: async () => pins } },
      { provide: PlacesService, useValue: { autocomplete, details } },
      { provide: MeService, useValue: { me: signal(baseMe) } },
    ],
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl('/trips/trip-1/search', TripSearchPage);
  const el = () => harness.routeNativeElement!;
  const until = (check: (page: HTMLElement) => void) =>
    vi.waitFor(() => {
      harness.detectChanges();
      check(el());
    });
  const type = (text: string) => {
    const box = el().querySelector<HTMLInputElement>('.search input')!;
    box.value = text;
    box.dispatchEvent(new Event('input'));
  };
  await until((page) => expect(page.textContent).toContain('All pins'));
  return { el, until, type, autocomplete, details };
}

const names = (page: HTMLElement, list: string) =>
  [...page.querySelectorAll(`${list} .hit .name`)].map((n) => n.textContent?.trim());

describe('TripSearchPage', () => {
  it('lists every pin (newest first) and every stop before anything is typed', async () => {
    const { el } = await open();
    expect(el().textContent).toContain('All pins · 2');
    expect(el().textContent).toContain('All stops · 2');
    expect(names(el(), '.pins-list')).toEqual(['Bun Cha Huong Lien', 'Cong Caphe']);
    expect(names(el(), '.stops-list')).toHaveLength(2);
  });

  it('finds stops and pins without accents', async () => {
    const { until, type } = await open();
    type('pho');
    await until((page) => expect(names(page, '.stops-list')).toEqual(['Phở Thìn']));

    type('obama'); // matches a pin's note
    await until((page) => expect(names(page, '.pins-list')).toEqual(['Bun Cha Huong Lien']));

    type('zzz');
    await until((page) => expect(page.textContent).toContain('Nothing on this trip matches'));
  });

  it('shows new Google places by itself from 3 letters, and opens Add a pin with the pick', async () => {
    const { el, until, type, autocomplete, details } = await open();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    type('ba'); // too short: Google isn't asked
    type('banh');
    // "Cong Caphe" is already a pin, so only the new place is offered
    await until((page) => expect(names(page, '.google-list')).toEqual(['Banh Mi 25']));
    expect(autocomplete).toHaveBeenCalledTimes(1);
    expect(autocomplete.mock.calls[0][0]).toMatchObject({
      input: 'banh',
      country: baseTrip.destination,
    });

    el().querySelector<HTMLButtonElement>('.google-list .hit')!.click();
    await until(() => expect(navigate).toHaveBeenCalled());
    // Same Google session for the typing and the pick
    expect(details).toHaveBeenCalledWith('g-new', autocomplete.mock.calls[0][0].sessionToken);
    expect(navigate).toHaveBeenCalledWith(['/trips', 'trip-1', 'pins', 'new'], {
      state: {
        pick: {
          suggestion: expect.objectContaining({ placeId: 'g-new' }),
          place: expect.objectContaining({ placeId: 'g-new' }),
        },
      },
    });
  });
});
