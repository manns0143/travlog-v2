import { TestBed } from '@angular/core/testing';
import { CountriesGeoService } from '../../core/globe/countries-geo.service';
import { PlaneSpinner } from './plane-spinner';

describe('PlaneSpinner', () => {
  it('is announced as loading, and works even if the outlines can’t load', async () => {
    HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as never;
    TestBed.configureTestingModule({
      imports: [PlaneSpinner],
      providers: [
        {
          provide: CountriesGeoService,
          useValue: { load: async () => Promise.reject(new Error('offline')) },
        },
      ],
    });
    const fixture = TestBed.createComponent(PlaneSpinner);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('canvas')?.getAttribute('aria-label')).toBe(
      'Loading',
    );
  });
});
