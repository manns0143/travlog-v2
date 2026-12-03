import { TestBed } from '@angular/core/testing';
import { GEOLOCATION, MyLocationService } from './my-location.service';

function fakeGeo() {
  let success: PositionCallback = () => {};
  let failure: PositionErrorCallback | null | undefined;
  const geo = {
    watchPosition: vi.fn((ok: PositionCallback, fail?: PositionErrorCallback | null) => {
      success = ok;
      failure = fail;
      return 7;
    }),
    clearWatch: vi.fn(),
    getCurrentPosition: vi.fn(),
  };
  const fix = (lat: number, lng: number, accuracy: number) =>
    success({ coords: { latitude: lat, longitude: lng, accuracy } } as GeolocationPosition);
  const fail = (code: number) =>
    failure?.({
      code,
      PERMISSION_DENIED: 1,
      POSITION_UNAVAILABLE: 2,
      TIMEOUT: 3,
    } as GeolocationPositionError);
  return { geo, fix, fail };
}

function setup() {
  const fake = fakeGeo();
  TestBed.configureTestingModule({ providers: [{ provide: GEOLOCATION, useValue: fake.geo }] });
  return { ...fake, service: TestBed.inject(MyLocationService) };
}

describe('MyLocationService', () => {
  it('asks for location only when started, then follows it', () => {
    const { geo, fix, service } = setup();
    expect(geo.watchPosition).not.toHaveBeenCalled();

    service.start();
    expect(service.status()).toBe('finding');
    fix(21.03, 105.85, 12);
    expect(service.status()).toBe('on');
    expect(service.position()).toEqual({ lat: 21.03, lng: 105.85, accuracy: 12 });

    service.start(); // a second tap doesn't start a second watch
    expect(geo.watchPosition).toHaveBeenCalledTimes(1);
  });

  it('explains a blocked permission and turns off', () => {
    const { geo, fail, service } = setup();
    service.start();
    fail(1);
    expect(service.status()).toBe('off');
    expect(service.error()).toContain('blocked');
    expect(geo.clearWatch).toHaveBeenCalledWith(7);
  });

  it('keeps the last position through a brief signal loss', () => {
    const { fix, fail, service } = setup();
    service.start();
    fix(21.03, 105.85, 12);
    fail(3); // timeout
    expect(service.status()).toBe('on');
    expect(service.error()).toBeNull();
  });
});
