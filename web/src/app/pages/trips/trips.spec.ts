import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { TripSummary } from '@travlog/shared';
import { todayIso } from '../../core/dates';
import { MeService } from '../../core/me.service';
import { TripsService } from '../../core/trips.service';
import { baseMe } from '../../../testing/fixtures';
import { TripsPage } from './trips';
import { CountriesGeoService } from '../../core/globe/countries-geo.service';

/** A date n days from today, so the tests keep working whatever the real date is. */
function inDays(n: number): string {
  const date = new Date();
  date.setDate(date.getDate() + n);
  return todayIso(date);
}

function trip(name: string, startDate: string | null, endDate: string | null): TripSummary {
  return {
    id: name,
    name,
    origin: 'IN',
    destination: 'VN',
    startDate,
    endDate,
    myRole: 'owner',
    memberCount: 1,
  };
}

async function render(trips: TripSummary[]) {
  TestBed.configureTestingModule({
    imports: [TripsPage],
    providers: [
      provideRouter([]),
      { provide: TripsService, useValue: { list: async () => trips } },
      { provide: MeService, useValue: { me: signal(baseMe) } },
      { provide: CountriesGeoService, useValue: { load: async () => [] } },
    ],
  });
  const fixture = TestBed.createComponent(TripsPage);
  const el = fixture.nativeElement as HTMLElement;
  await vi.waitFor(async () => {
    await fixture.whenStable();
    expect(el.textContent).not.toContain('Loading');
  });
  return el;
}

const texts = (el: HTMLElement, selector: string) =>
  [...el.querySelectorAll(selector)].map((node) => node.textContent?.trim());

// jsdom can't draw: give the globe's canvas a do-nothing context
HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as never;

describe('TripsPage', () => {
  window.matchMedia = vi.fn(() => ({ matches: false }) as MediaQueryList);
  it('groups trips into now & upcoming, past, and places I’ve been', async () => {
    const el = await render([
      trip('Past trip', inDays(-30), inDays(-25)), // API order: newest first, undated last
      trip('Upcoming trip', inDays(10), inDays(12)),
      trip('Now trip', inDays(-1), inDays(1)),
      trip('Old place', null, null),
    ]);

    expect(texts(el, '.section-label')).toEqual(['Now & upcoming', 'Past', 'Places I’ve been']);
    expect(texts(el, '.title')).toEqual(['Now trip', 'Upcoming trip', 'Past trip', 'Old place']);
    expect(el.querySelectorAll('.now')).toHaveLength(1);
  });

  it('shows the empty state when there are no trips', async () => {
    const el = await render([]);
    expect(el.textContent).toContain('No trips yet');
  });
});
