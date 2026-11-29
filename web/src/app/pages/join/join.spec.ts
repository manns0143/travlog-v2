import { Location } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { InvitePreview } from '@travlog/shared';
import { AuthService } from '../../core/auth/auth.service';
import { SharingService } from '../../core/sharing.service';
import { JoinPage } from './join';

const TOKEN = 'A'.repeat(43);

const preview: InvitePreview = {
  tripId: 'trip-1',
  tripName: 'Vietnam 2026',
  destination: 'VN',
  startDate: '2026-11-07',
  endDate: '2026-11-13',
  ownerName: 'Mann',
  role: 'editor',
  memberCount: 3,
  myRole: null,
};

interface Options {
  /** What comes after '#' in the link, or null for no token. */
  fragment?: string | null;
  signedIn?: boolean;
  lookup?: () => Promise<InvitePreview>;
}

async function open({
  fragment = TOKEN,
  signedIn = true,
  lookup = async () => preview,
}: Options = {}) {
  const sharing = {
    lookup: vi.fn(lookup),
    accept: vi.fn(async () => ({ tripId: 'trip-1', role: 'editor' as const })),
  };

  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: 'join', component: JoinPage }]),
      {
        provide: AuthService,
        useValue: {
          ready: Promise.resolve(null),
          idToken: async () => (signedIn ? 'a.b.c' : null),
          signInWithGoogle: vi.fn(async () => {}),
        },
      },
      { provide: SharingService, useValue: sharing },
    ],
  });

  const replaceState = vi.spyOn(TestBed.inject(Location), 'replaceState');
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(fragment ? `/join#${fragment}` : '/join', JoinPage);
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

  /** Re-render and check, retrying until it passes (the page loads asynchronously). */
  const until = (check: (text: string) => void) =>
    vi.waitFor(() => {
      harness.detectChanges();
      check(harness.routeNativeElement?.textContent ?? '');
    });

  return { harness, sharing, replaceState, navigate, until };
}

describe('JoinPage', () => {
  beforeEach(() => sessionStorage.clear());

  it('reads the invite from the link and removes it from the address bar', async () => {
    const { sharing, replaceState, until } = await open();
    await until((text) => expect(text).toContain('Join “Vietnam 2026”?'));

    expect(sharing.lookup).toHaveBeenCalledWith(TOKEN);
    expect(replaceState).toHaveBeenCalledWith('/join');
    expect(sessionStorage.getItem('travlog.pendingInvite')).toBe(TOKEN);
  });

  it('asks signed-out visitors to sign in first', async () => {
    const { sharing, until } = await open({ signedIn: false });
    await until((text) => expect(text).toContain('You’re invited'));
    expect(sharing.lookup).not.toHaveBeenCalled();
  });

  it('joins and opens the trip', async () => {
    const { harness, sharing, navigate, until } = await open();
    await until((text) => expect(text).toContain('Join trip'));

    harness.routeNativeElement!.querySelector<HTMLButtonElement>('.button-primary')!.click();

    await vi.waitFor(() =>
      expect(navigate).toHaveBeenCalledWith(['/trips', 'trip-1'], { replaceUrl: true }),
    );
    expect(sharing.accept).toHaveBeenCalledWith(TOKEN);
    expect(sessionStorage.getItem('travlog.pendingInvite')).toBeNull();
  });

  it('shows "Link not valid" for an expired or cancelled link', async () => {
    const { until } = await open({
      lookup: async () => Promise.reject(new HttpErrorResponse({ status: 404 })),
    });
    await until((text) => expect(text).toContain('Link not valid'));
  });

  it('tells existing members they are already in', async () => {
    const { until } = await open({ lookup: async () => ({ ...preview, myRole: 'editor' }) });
    await until((text) => expect(text).toContain('You’re already in'));
  });

  it('shows "Link not valid" when the link has no token', async () => {
    const { sharing, until } = await open({ fragment: null });
    await until((text) => expect(text).toContain('Link not valid'));
    expect(sharing.lookup).not.toHaveBeenCalled();
  });
});
