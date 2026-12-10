import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';
import { offlineInterceptor } from './offline.interceptor';
import { OfflineService } from './offline.service';
import { MemoryOfflineStore, OFFLINE_STORE } from './offline-store';

const TRIP_URL = `${environment.apiUrl}/trips/t1`;
const TRIP = { id: 't1', name: 'Vietnam' };

function setup() {
  const store = new MemoryOfflineStore();
  const user = signal<object | null>({ uid: 'user-1' });
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(withInterceptors([offlineInterceptor])),
      provideHttpClientTesting(),
      { provide: OFFLINE_STORE, useValue: store },
      { provide: AuthService, useValue: { user } },
    ],
  });
  return {
    store,
    user,
    http: TestBed.inject(HttpClient),
    ctrl: TestBed.inject(HttpTestingController),
    offline: TestBed.inject(OfflineService),
  };
}

const networkDown = new ProgressEvent('error');

describe('offlineInterceptor', () => {
  it('saves what it reads, serves it when the network fails, and goes back to live', async () => {
    const { store, http, ctrl, offline } = setup();

    const first = firstValueFrom(http.get(TRIP_URL));
    ctrl.expectOne(TRIP_URL).flush(TRIP);
    expect(await first).toEqual(TRIP);
    await vi.waitFor(async () => expect(await store.get(TRIP_URL)).toBeDefined());
    expect(offline.showing()).toBe(false);

    const second = firstValueFrom(http.get(TRIP_URL));
    ctrl.expectOne(TRIP_URL).error(networkDown);
    expect(await second).toEqual(TRIP);
    expect(offline.showing()).toBe(true);
    expect(offline.savedAt()).toBeTypeOf('number');

    const third = firstValueFrom(http.get(TRIP_URL));
    ctrl.expectOne(TRIP_URL).flush({ ...TRIP, name: 'Vietnam 2026' });
    expect(await third).toEqual({ ...TRIP, name: 'Vietnam 2026' });
    expect(offline.showing()).toBe(false);
  });

  it('passes real server answers through, even with a saved copy', async () => {
    const { store, http, ctrl } = setup();
    await store.put(TRIP_URL, { savedAt: 1, body: TRIP });

    const res = firstValueFrom(http.get(TRIP_URL));
    ctrl
      .expectOne(TRIP_URL)
      .flush({ error: 'not_found' }, { status: 404, statusText: 'Not Found' });
    await expect(res).rejects.toMatchObject({ status: 404 });
  });

  it('still fails when offline with nothing saved', async () => {
    const { http, ctrl } = setup();
    const res = firstValueFrom(http.get(TRIP_URL));
    ctrl.expectOne(TRIP_URL).error(networkDown);
    await expect(res).rejects.toMatchObject({ status: 0 });
  });

  it('never saves Google content or anything that isn’t a read', async () => {
    const { store, http, ctrl } = setup();
    const infoUrl = `${environment.apiUrl}/places/ChIJ_abc_1234/info`;
    const info = firstValueFrom(http.get(infoUrl));
    ctrl.expectOne(infoUrl).flush({ rating: 4.6 });
    await info;

    const created = firstValueFrom(http.post(`${environment.apiUrl}/trips`, {}));
    ctrl.expectOne(`${environment.apiUrl}/trips`).flush(TRIP);
    await created;

    expect(await store.get(infoUrl)).toBeUndefined();
    expect(await store.get(`${environment.apiUrl}/trips`)).toBeUndefined();
  });

  it('forgets everything on sign-out', async () => {
    const { store, user } = setup();
    await store.put(TRIP_URL, { savedAt: 1, body: TRIP });

    user.set(null);
    TestBed.tick();
    await vi.waitFor(async () => expect(await store.get(TRIP_URL)).toBeUndefined());
  });
});
