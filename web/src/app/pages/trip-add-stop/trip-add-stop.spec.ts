import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { AutocompleteRequest, PlaceLocation, PlaceSuggestion, Stop } from '@travlog/shared';
import { ItineraryService } from '../../core/itinerary.service';
import { PlacesService } from '../../core/places.service';
import { TripsService } from '../../core/trips.service';
import { baseTrip } from '../../../testing/fixtures';
import { TripAddStopPage } from './trip-add-stop';

const results: PlaceSuggestion[] = [
  {
    placeId: 'ChIJ_temple_1',
    name: 'Temple of Literature',
    secondary: 'Hanoi',
    types: ['tourist_attraction'],
  },
];

const place: PlaceLocation = {
  placeId: 'ChIJ_temple_1',
  address: '58 Quoc Tu Giam, Hanoi',
  location: { lat: 21.0293, lng: 105.8355 },
  types: [],
};

async function open() {
  const places = {
    autocomplete: vi.fn(async (_body: AutocompleteRequest) => results),
    details: vi.fn(async (_placeId: string, _session: string) => place),
  };
  const itinerary = {
    list: async () => [],
    create: vi.fn(async (_tripId: string, _body: object) => ({}) as Stop),
  };

  TestBed.configureTestingModule({
    providers: [
      provideRouter(
        [{ path: 'trips/:id/add', component: TripAddStopPage }],
        withComponentInputBinding(),
      ),
      { provide: TripsService, useValue: { get: async () => baseTrip } },
      { provide: ItineraryService, useValue: itinerary },
      { provide: PlacesService, useValue: places },
    ],
  });

  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl('/trips/trip-1/add?day=2026-11-07', TripAddStopPage);
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

  const el = () => harness.routeNativeElement!;
  const until = (check: (el: HTMLElement) => void) =>
    vi.waitFor(() => {
      harness.detectChanges();
      check(el());
    });
  const type = (text: string) => {
    const box = el().querySelector<HTMLInputElement>('.search input')!;
    box.value = text;
    box.dispatchEvent(new Event('input'));
  };
  const click = (selector: string) => el().querySelector<HTMLElement>(selector)!.click();

  // Wait until the trip has loaded (the placeholder names its country)
  await until((page) =>
    expect(page.querySelector<HTMLInputElement>('.search input')?.placeholder).toContain('Vietnam'),
  );
  return { places, itinerary, navigate, until, type, click };
}

describe('TripAddStopPage', () => {
  it('searches once, after typing pauses, in the trip’s country', async () => {
    const { places, until, type } = await open();
    type('te');
    type('tem');
    type('temple');

    await vi.waitFor(() => expect(places.autocomplete).toHaveBeenCalledTimes(1));
    expect(places.autocomplete).toHaveBeenCalledWith(
      expect.objectContaining({ input: 'temple', country: 'VN' }),
    );
    await until((el) => expect(el.textContent).toContain('Temple of Literature'));
  });

  it('looks up the pick with the same session, then starts a new one', async () => {
    const { places, until, type, click } = await open();
    type('temple');
    await until((el) => expect(el.querySelector('.result')).not.toBeNull());
    const firstSession = places.autocomplete.mock.calls[0]![0].sessionToken;

    click('.result');
    await vi.waitFor(() =>
      expect(places.details).toHaveBeenCalledWith('ChIJ_temple_1', firstSession),
    );

    await until((el) => expect(el.querySelector('.change')).not.toBeNull());
    click('.change');
    await until((el) => expect(el.querySelector('.search input')).not.toBeNull());
    type('pho');
    await vi.waitFor(() => expect(places.autocomplete).toHaveBeenCalledTimes(2));
    expect(places.autocomplete.mock.calls[1]![0].sessionToken).not.toBe(firstSession);
  });

  it('adds the stop to the chosen day and goes back to it', async () => {
    const { itinerary, navigate, until, type, click } = await open();
    type('temple');
    await until((el) => expect(el.querySelector('.result')).not.toBeNull());
    click('.result');
    await until((el) => expect(el.textContent).toContain('Add to trip'));

    click('.button-primary');
    await vi.waitFor(() =>
      expect(navigate).toHaveBeenCalledWith(['/trips', 'trip-1'], {
        queryParams: { day: '2026-11-07' },
        replaceUrl: true,
      }),
    );
    expect(itinerary.create).toHaveBeenCalledWith(
      'trip-1',
      expect.objectContaining({
        name: 'Temple of Literature',
        kind: 'destination',
        date: '2026-11-07',
        placeId: 'ChIJ_temple_1',
        location: place.location,
        arriveBy: null,
        flight: null,
      }),
    );
  });
});
