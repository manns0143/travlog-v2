import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { PlaceInfo } from '@travlog/shared';
import { PlacesService } from '../../core/places.service';
import { PlaceInfoPage, stars } from './place-info';

const info: PlaceInfo = {
  placeId: 'ChIJ_hoan_kiem_1',
  rating: 4.6,
  ratingCount: 1234,
  openNow: true,
  hours: ['Monday: Open 24 hours', 'Tuesday: Open 24 hours'],
  reviews: [
    {
      author: 'Lan',
      authorUri: 'https://maps.google.com/lan',
      authorPhotoUri: null,
      rating: 5,
      text: 'Lovely at night',
      relativeTime: '2 weeks ago',
    },
  ],
  photos: Array.from({ length: 5 }, (_, i) => ({
    name: `places/ChIJ_hoan_kiem_1/photos/photo_${i}`,
    width: 4000,
    height: 3000,
    attributions: [{ name: `Photographer ${i}`, uri: null }],
  })),
  googleMapsUri: 'https://maps.google.com/?cid=1',
};

async function open() {
  const places = {
    info: vi.fn(async () => info),
    photoUrl: vi.fn(async (name: string) => `https://lh3.googleusercontent.com/${name}`),
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter(
        [{ path: 'places/:placeId', component: PlaceInfoPage }],
        withComponentInputBinding(),
      ),
      { provide: PlacesService, useValue: places },
    ],
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl('/places/ChIJ_hoan_kiem_1?name=Hoan%20Kiem%20Lake', PlaceInfoPage);
  const el = () => harness.routeNativeElement!;
  const until = (check: (page: HTMLElement) => void) =>
    vi.waitFor(() => {
      harness.detectChanges();
      check(el());
    });
  return { places, el, until };
}

describe('PlaceInfoPage', () => {
  it('shows rating, opening, hours and reviews, with Google’s credits', async () => {
    const { el, until } = await open();
    await until((page) => expect(page.textContent).toContain('Lovely at night'));

    const text = el().textContent ?? '';
    expect(text).toContain('Hoan Kiem Lake');
    expect(text).toContain('4.6');
    expect(text).toContain('1,234 reviews');
    expect(text).toContain('Open now');
    expect(text).toContain('Monday: Open 24 hours');
    expect(text).not.toContain('Tuesday'); // only today's line until "Show all days"
    expect(text).toContain('Photographer 0');
    expect(stars(4.6)).toBe('★★★★½');
  });

  it('loads photos three at a time, to save the daily allowance', async () => {
    const { places, el, until } = await open();
    await until((page) => {
      expect(page.querySelectorAll('.photo img')).toHaveLength(3);
      expect(page.querySelector<HTMLButtonElement>('.more')!.disabled).toBe(false);
    });
    expect(places.photoUrl).toHaveBeenCalledTimes(3);

    el().querySelector<HTMLButtonElement>('.more')!.click();
    await until((page) => expect(page.querySelectorAll('.photo img')).toHaveLength(5));
    expect(places.photoUrl).toHaveBeenCalledTimes(5);
    expect(el().querySelector('.more')).toBeNull(); // nothing left to load
  });
});
