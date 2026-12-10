import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import type { Me } from '@travlog/shared';
import { MeService } from '../me.service';
import { AuthService } from './auth.service';

/** Waits for the saved session to be restored, then asks Firebase directly. */
async function isSignedIn(auth: AuthService): Promise<boolean> {
  await auth.ready;
  try {
    return (await auth.idToken()) !== null;
  } catch {
    // Offline with an expired token: Firebase can't refresh it, but still knows who you are
    return auth.user() != null;
  }
}

async function loadProfile(meService: MeService): Promise<Me> {
  return meService.me() ?? meService.load();
}

/** Welcome page: only for signed-out people. */
export const guestOnly: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return (await isSignedIn(auth)) ? router.createUrlTree(['/']) : true;
};

/** "Where's home?": signed in, but no home country yet. */
export const requireSetup: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const meService = inject(MeService);
  const router = inject(Router);

  if (!(await isSignedIn(auth))) return router.createUrlTree(['/welcome']);
  try {
    const me = await loadProfile(meService);
    return me.homeCountry ? router.createUrlTree(['/']) : true;
  } catch {
    return router.createUrlTree(['/status']);
  }
};

/** Everything else: signed in AND home country set. */
export const requireProfile: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const meService = inject(MeService);
  const router = inject(Router);

  if (!(await isSignedIn(auth))) return router.createUrlTree(['/welcome']);
  try {
    const me = await loadProfile(meService);
    return me.homeCountry ? true : router.createUrlTree(['/setup']);
  } catch {
    return router.createUrlTree(['/status']);
  }
};
