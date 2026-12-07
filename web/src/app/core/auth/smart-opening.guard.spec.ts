import { EnvironmentInjector, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  Router,
  UrlTree,
  provideRouter,
  type ActivatedRouteSnapshot,
  type RouterStateSnapshot,
} from '@angular/router';
import type { TripSummary } from '@travlog/shared';
import { todayIso } from '../dates';
import { TripsService } from '../trips.service';
import { smartOpening } from './smart-opening.guard';

function inDays(n: number): string {
  const date = new Date();
  date.setDate(date.getDate() + n);
  return todayIso(date);
}

const onNow: TripSummary = {
  id: 'trip-now',
  name: 'Vietnam',
  origin: 'IN',
  destination: 'VN',
  startDate: inDays(-1),
  endDate: inDays(2),
  myRole: 'owner',
  memberCount: 1,
};

function run(navigatedBefore: boolean) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: TripsService, useValue: { list: async () => [onNow] } },
    ],
  });
  const router = TestBed.inject(Router);
  // "navigated" is true once any navigation has finished; set it as each case needs
  Object.defineProperty(router, 'navigated', { configurable: true, value: navigatedBefore });
  return runInInjectionContext(TestBed.inject(EnvironmentInjector), () =>
    smartOpening({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
  ) as Promise<boolean | UrlTree>;
}

describe('smartOpening', () => {
  it('opens the trip that’s on now when the app starts', async () => {
    const result = await run(false);
    expect(result instanceof UrlTree ? result.toString() : result).toBe('/trips/trip-now');
  });

  it('leaves you on Trips when you come back to it later', async () => {
    expect(await run(true)).toBe(true);
  });
});
