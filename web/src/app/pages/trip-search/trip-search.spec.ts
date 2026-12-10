import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { Pin, PlaceSearchHit } from '@travlog/shared';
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

const hit = (placeId: string, name: string): PlaceSearchHit => ({
  placeId,
  name,
  address: `${name} street, Hanoi`,
  location: { lat: 21.02, lng: 105.84 },
  types: ['restaurant'],
});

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
  // The full search repeats one quick result and one saved pin, plus one new place
  const search = vi.fn(async (_body: { query: string }) => [
    hit('g-new', 'Banh Mi 25'),
    hit('g-saved', 'Cong Caphe'),
    hit('g-extra', 'Banh Mi Huynh Hoa'),
  ]);

  TestBed.configureTestingModule({
    providers: [
      provideRouter(
        [{ path: 'trips/:id/search', component: TripSearchPage }],
        withComponentInputBinding(),
      ),
      { provide: TripsService, useValue: { get: async () => baseTrip } },
      { provide: ItineraryService, useValue: { list: async () => stops } },
      { provide: PinsService, useValue: { list: async () => pins } },
      { provide: PlacesService, useValue: { autocomplete, details, search } },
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
  return { el, until, type, autocomplete, details, search };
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

  it('asks the full search only on tap, shows only new places, and pins one without a details call', async () => {
    const { el, until, type, details, search } = await open();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    type('banh');
    await until((page) => expect(page.querySelector('.more-button')).not.toBeNull());
    expect(search).not.toHaveBeenCalled(); // never automatic

    el().querySelector<HTMLButtonElement>('.more-button')!.click();
    // Already in the quick results or saved as a pin: not repeated
    await until((page) => expect(names(page, '.more-list')).toEqual(['Banh Mi Huynh Hoa']));
    expect(search.mock.calls[0][0]).toMatchObject({ query: 'banh', country: baseTrip.destination });

    el().querySelector<HTMLButtonElement>('.more-list .hit')!.click();
    await until(() => expect(navigate).toHaveBeenCalled());
    expect(details).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/trips', 'trip-1', 'pins', 'new'], {
      state: {
        pick: {
          suggestion: expect.objectContaining({ placeId: 'g-extra', name: 'Banh Mi Huynh Hoa' }),
          place: expect.objectContaining({
            placeId: 'g-extra',
            location: { lat: 21.02, lng: 105.84 },
          }),
        },
      },
    });

    type('banh m'); // new text: the old full results are cleared and the button is back
    await until((page) => {
      expect(page.querySelector('.more-list')).toBeNull();
      expect(page.querySelector('.more-button')).not.toBeNull();
    });
  });
});
