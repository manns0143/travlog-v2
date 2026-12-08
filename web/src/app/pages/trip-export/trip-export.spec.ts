import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { ItineraryService } from '../../core/itinerary.service';
import { PinsService } from '../../core/pins.service';
import { ToastService } from '../../core/toast.service';
import { TripsService } from '../../core/trips.service';
import { baseTrip, makeStop } from '../../../testing/fixtures';
import { TripExportPage } from './trip-export';

describe('TripExportPage', () => {
  it('shows the trip and copies it as text where there’s no share sheet', async () => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    const writeText = vi.fn(async (_text: string) => {});
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });

    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          [{ path: 'trips/:id/export', component: TripExportPage }],
          withComponentInputBinding(),
        ),
        { provide: TripsService, useValue: { get: async () => baseTrip } },
        {
          provide: ItineraryService,
          useValue: { list: async () => [makeStop({ id: 'lake', name: 'Hoan Kiem Lake' })] },
        },
        { provide: PinsService, useValue: { list: async () => [] } },
      ],
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/trips/trip-1/export', TripExportPage);
    const el = () => harness.routeNativeElement!;
    await vi.waitFor(() => {
      harness.detectChanges();
      expect(el().textContent).toContain('Hoan Kiem Lake');
    });

    expect(el().querySelector('.share')?.textContent).toContain('Copy as text');
    el().querySelector<HTMLButtonElement>('.share')!.click();
    await vi.waitFor(() => expect(writeText).toHaveBeenCalled());
    expect(writeText.mock.calls[0]![0]).toContain('Day 1 · Sat 7 Nov\n1. Hoan Kiem Lake');
    await vi.waitFor(() =>
      expect(TestBed.inject(ToastService).message()).toBe('Trip copied as text'),
    );
  });
});
