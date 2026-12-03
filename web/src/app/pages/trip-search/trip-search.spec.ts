import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { Pin } from '@travlog/shared';
import { ItineraryService } from '../../core/itinerary.service';
import { MeService } from '../../core/me.service';
import { PinsService } from '../../core/pins.service';
import { TripsService } from '../../core/trips.service';
import { baseMe, baseTrip, makeStop } from '../../../testing/fixtures';
import { TripSearchPage } from './trip-search';

const pin = (id: string, name: string, createdAt: string, note: string | null = null): Pin => ({
  id,
  tripId: 'trip-1',
  name,
  note,
  category: 'food',
  placeId: null,
  address: null,
  location: { lat: 21.03, lng: 105.85 },
  createdBy: 'user-1',
  createdAt,
  updatedAt: createdAt,
});

const pins = [
  pin('p1', 'Cong Caphe', '2026-11-01T00:00:00.000Z'),
  pin('p2', 'Bun Cha Huong Lien', '2026-11-02T00:00:00.000Z', 'Obama ate here'),
];
const stops = [
  makeStop({ id: 's1', name: 'Phở Thìn' }),
  makeStop({ id: 's2', name: 'Hoan Kiem Lake' }),
];

async function open() {
  TestBed.configureTestingModule({
    providers: [
      provideRouter(
        [{ path: 'trips/:id/search', component: TripSearchPage }],
        withComponentInputBinding(),
      ),
      { provide: TripsService, useValue: { get: async () => baseTrip } },
      { provide: ItineraryService, useValue: { list: async () => stops } },
      { provide: PinsService, useValue: { list: async () => pins } },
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
  return { el, until, type };
}

const names = (page: HTMLElement) =>
  [...page.querySelectorAll('.hit .name')].map((n) => n.textContent?.trim());

describe('TripSearchPage', () => {
  it('lists every pin, newest first, before anything is typed', async () => {
    const { el } = await open();
    expect(el().textContent).toContain('All pins · 2');
    expect(names(el())).toEqual(['Bun Cha Huong Lien', 'Cong Caphe']);
  });

  it('finds stops and pins without accents, and offers a Google search', async () => {
    const { el, until, type } = await open();
    type('pho');
    await until((page) => expect(names(page)).toEqual(['Phở Thìn']));

    type('obama'); // matches a pin's note
    await until((page) => expect(names(page)).toEqual(['Bun Cha Huong Lien']));

    type('zzz');
    await until((page) => expect(page.textContent).toContain('Nothing on this trip matches'));
    expect(el().querySelector('.google')?.getAttribute('href')).toContain('/pins/new?q=zzz');
  });
});
