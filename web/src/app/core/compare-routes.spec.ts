import { TestBed } from '@angular/core/testing';
import type { RouteResult } from '@travlog/shared';
import { makeStop } from '../../testing/fixtures';
import {
  CompareCache,
  type CompareRoute,
  loadLastFrom,
  loadRoutes,
  metres,
  pinKey,
  refreshEndpoint,
  saveLastFrom,
  saveRoutes,
  stopEndpoint,
} from './compare-routes';

describe('compare routes', () => {
  beforeEach(() => localStorage.clear());

  it('measures straight-line distance', () => {
    const d = metres({ lat: 21.0287, lng: 105.8524 }, { lat: 21.0293, lng: 105.8355 });
    expect(d).toBeGreaterThan(1600);
    expect(d).toBeLessThan(1900);
  });

  it('refreshes saved stops and pins from the trip, and drops deleted ones', () => {
    const stop = makeStop({ id: 's1', name: 'New name', location: { lat: 1, lng: 2 } });
    const old = {
      kind: 'place' as const,
      key: 'stop:s1',
      name: 'Old name',
      location: { lat: 0, lng: 0 },
    };
    expect(refreshEndpoint(old, [stop], [])).toEqual(stopEndpoint(stop));

    const gone = {
      kind: 'place' as const,
      key: pinKey('gone'),
      name: 'x',
      location: { lat: 0, lng: 0 },
    };
    expect(refreshEndpoint(gone, [stop], [])).toBeNull();

    const google = {
      kind: 'place' as const,
      key: 'g:abc',
      name: 'Cafe',
      location: { lat: 3, lng: 4 },
    };
    expect(refreshEndpoint(google, [], [])).toBe(google);
    expect(refreshEndpoint({ kind: 'me' }, [], [])).toEqual({ kind: 'me' });
  });

  it('keeps routes per trip and ignores anything broken', () => {
    const routes: CompareRoute[] = [{ id: 'r1', from: { kind: 'me' }, to: null }];
    saveRoutes('trip-1', routes);
    expect(loadRoutes('trip-1')).toEqual(routes);
    expect(loadRoutes('trip-2')).toEqual([]);

    localStorage.setItem('travlog.compare.trip-3', '{not json');
    expect(loadRoutes('trip-3')).toEqual([]);

    localStorage.setItem(
      'travlog.compare.trip-4',
      JSON.stringify([{ id: 'r', from: { kind: 'place', key: 'x' }, to: null }]),
    );
    expect(loadRoutes('trip-4')).toEqual([{ id: 'r', from: null, to: null }]);
  });

  it('remembers the last start per trip', () => {
    expect(loadLastFrom('trip-1')).toBeNull();
    saveLastFrom('trip-1', { kind: 'me' });
    expect(loadLastFrom('trip-1')).toEqual({ kind: 'me' });
    expect(loadLastFrom('trip-2')).toBeNull();
  });

  it('reuses a route for 10 minutes, treating a few metres apart as the same', () => {
    const cache = TestBed.inject(CompareCache);
    let now = 0;
    cache.now = () => now;
    const a = { lat: 21.02871, lng: 105.85241 };
    const b = { lat: 21.0293, lng: 105.8355 };
    const route: RouteResult = {
      mode: 'walk',
      distanceMeters: 1,
      durationSeconds: 1,
      polyline: null,
    };

    expect(cache.get('walk', a, b)).toBeUndefined();
    cache.set('walk', a, b, route);
    expect(cache.get('walk', { lat: 21.02872, lng: 105.85239 }, b)).toBe(route);
    expect(cache.get('driveTraffic', a, b)).toBeUndefined();

    now = 11 * 60_000;
    expect(cache.get('walk', a, b)).toBeUndefined();
  });
});
