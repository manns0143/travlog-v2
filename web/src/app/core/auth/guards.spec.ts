import { TestBed } from '@angular/core/testing';
import {
  Router,
  UrlTree,
  provideRouter,
  type ActivatedRouteSnapshot,
  type CanActivateFn,
  type RouterStateSnapshot,
} from '@angular/router';
import type { Me } from '@travlog/shared';
import { baseMe } from '../../../testing/fixtures';
import { MeService } from '../me.service';
import { AuthService } from './auth.service';
import { guestOnly, requireProfile, requireSetup } from './guards';

interface Setup {
  signedIn: boolean;
  /** What loading the profile gives: a profile, or an Error to simulate the API being down. */
  me?: Me | Error;
}

function setup({ signedIn, me = baseMe }: Setup) {
  const load = vi.fn(async () => {
    if (me instanceof Error) throw me;
    return me;
  });
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: AuthService,
        useValue: {
          ready: Promise.resolve(null),
          idToken: async () => (signedIn ? 'a.b.c' : null),
        },
      },
      { provide: MeService, useValue: { me: () => null, load } },
    ],
  });
  return { load };
}

/** Runs a guard; returns true, or the URL it redirects to. */
async function run(guard: CanActivateFn): Promise<true | string> {
  const result = await TestBed.runInInjectionContext(() =>
    guard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
  );
  if (result instanceof UrlTree) return TestBed.inject(Router).serializeUrl(result);
  return result as true;
}

describe('guestOnly (Welcome)', () => {
  it('lets signed-out people in', async () => {
    setup({ signedIn: false });
    expect(await run(guestOnly)).toBe(true);
  });

  it('sends signed-in people to Trips', async () => {
    setup({ signedIn: true });
    expect(await run(guestOnly)).toBe('/');
  });
});

describe('requireSetup (Where’s home?)', () => {
  it('sends signed-out people to Welcome without calling the API', async () => {
    const { load } = setup({ signedIn: false });
    expect(await run(requireSetup)).toBe('/welcome');
    expect(load).not.toHaveBeenCalled();
  });

  it('lets in people with no home country yet', async () => {
    setup({ signedIn: true, me: { ...baseMe, homeCountry: null } });
    expect(await run(requireSetup)).toBe(true);
  });

  it('sends people who already have a home country to Trips', async () => {
    setup({ signedIn: true });
    expect(await run(requireSetup)).toBe('/');
  });

  it('sends people to Status when the API cannot be reached', async () => {
    setup({ signedIn: true, me: new Error('offline') });
    expect(await run(requireSetup)).toBe('/status');
  });
});

describe('requireProfile (Trips, Profile)', () => {
  it('sends signed-out people to Welcome', async () => {
    setup({ signedIn: false });
    expect(await run(requireProfile)).toBe('/welcome');
  });

  it('sends people without a home country to setup', async () => {
    setup({ signedIn: true, me: { ...baseMe, homeCountry: null } });
    expect(await run(requireProfile)).toBe('/setup');
  });

  it('lets in people with a complete profile', async () => {
    setup({ signedIn: true });
    expect(await run(requireProfile)).toBe(true);
  });

  it('sends people to Status when the API cannot be reached', async () => {
    setup({ signedIn: true, me: new Error('offline') });
    expect(await run(requireProfile)).toBe('/status');
  });
});
