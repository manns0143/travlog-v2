import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { CreatePinRequest, PlaceLocation, PlaceSuggestion } from '@travlog/shared';
import { ItineraryService } from '../../core/itinerary.service';
import { PinsService } from '../../core/pins.service';
import { PlacesService } from '../../core/places.service';
import { TripsService } from '../../core/trips.service';
import { baseTrip } from '../../../testing/fixtures';
import { TripAddPinPage } from './trip-add-pin';

const place: PlaceLocation = {
  placeId: 'ChIJ_siesta_1',
  address: '94 Ma May, Hanoi',
  location: { lat: 21.0345, lng: 105.8532 },
  types: [],
};

async function open(types: string[]) {
  const suggestion: PlaceSuggestion = {
    placeId: 'ChIJ_siesta_1',
    name: 'Hanoi La Siesta',
    secondary: 'Hanoi',
    types,
  };
  const pins = { create: vi.fn(async (_tripId: string, _body: CreatePinRequest) => ({})) };

  TestBed.configureTestingModule({
    providers: [
      provideRouter(
        [{ path: 'trips/:id/pins/new', component: TripAddPinPage }],
        withComponentInputBinding(),
      ),
      { provide: TripsService, useValue: { get: async () => baseTrip } },
      { provide: ItineraryService, useValue: { list: async () => [] } },
      { provide: PinsService, useValue: pins },
      {
        provide: PlacesService,
        useValue: { autocomplete: async () => [suggestion], details: async () => place },
      },
    ],
  });

  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl('/trips/trip-1/pins/new', TripAddPinPage);
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const el = () => harness.routeNativeElement!;
  const until = (check: (page: HTMLElement) => void) =>
    vi.waitFor(() => {
      harness.detectChanges();
      check(el());
    });

  // search and pick
  await until((page) =>
    expect(page.querySelector<HTMLInputElement>('.search input')?.placeholder).toContain('Vietnam'),
  );
  const box = el().querySelector<HTMLInputElement>('.search input')!;
  box.value = 'siesta';
  box.dispatchEvent(new Event('input'));
  await until((page) => expect(page.querySelector('.result')).not.toBeNull());
  el().querySelector<HTMLButtonElement>('.result')!.click();
  await until((page) => expect(page.textContent).toContain('Add pin'));

  const selectedType = () => el().querySelector('.segmented .on')?.textContent?.trim();
  return { pins, navigate, el, selectedType };
}

describe('TripAddPinPage', () => {
  it('guesses the type from Google and saves the pin', async () => {
    const { pins, navigate, el, selectedType } = await open(['lodging']);
    expect(selectedType()).toBe('Hotel');

    el().querySelector<HTMLButtonElement>('.button-primary')!.click();
    await vi.waitFor(() =>
      expect(navigate).toHaveBeenCalledWith(['/trips', 'trip-1'], { replaceUrl: true }),
    );
    expect(pins.create).toHaveBeenCalledWith(
      'trip-1',
      expect.objectContaining({
        name: 'Hanoi La Siesta',
        category: 'hotel',
        location: place.location,
        placeId: 'ChIJ_siesta_1',
        note: null,
      }),
    );
  });

  it('treats ordinary places as sights', async () => {
    const { selectedType } = await open(['tourist_attraction']);
    expect(selectedType()).toBe('Sight');
  });
});
