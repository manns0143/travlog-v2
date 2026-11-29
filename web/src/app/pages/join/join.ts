import { Component, OnInit, inject, signal } from '@angular/core';
import { Location } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { countryName, type CountryCode, type InvitePreview } from '@travlog/shared';
import { GoogleButton } from '../../components/google-button/google-button';
import { apiErrorMessage, isNotFound } from '../../core/api-error';
import { AuthService } from '../../core/auth/auth.service';
import { flagEmoji } from '../../core/countries';
import { describeDates } from '../../core/dates';
import { roleLabel } from '../../core/roles';
import { SharingService } from '../../core/sharing.service';

const PENDING_KEY = 'travlog.pendingInvite';
const TOKEN_FORMAT = /^[A-Za-z0-9_-]{43}$/;

type JoinState =
  | { kind: 'checking' }
  | { kind: 'signed-out' }
  | { kind: 'invalid' }
  | { kind: 'error'; message: string }
  | { kind: 'preview'; preview: InvitePreview };

@Component({
  selector: 'tl-join',
  imports: [RouterLink, GoogleButton],
  templateUrl: './join.html',
  styleUrl: './join.scss',
})
export class JoinPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly location = inject(Location);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly sharing = inject(SharingService);

  protected readonly state = signal<JoinState>({ kind: 'checking' });
  protected readonly busy = signal(false);
  protected readonly actionError = signal<string | null>(null);

  protected readonly flag = flagEmoji;
  protected readonly countryName = (code: CountryCode) => countryName(code);
  protected readonly describeDates = describeDates;
  protected readonly roleLabel = roleLabel;

  private token: string | null = null;

  async ngOnInit(): Promise<void> {
    const fromUrl = this.route.snapshot.fragment;
    if (fromUrl) {
      sessionStorage.setItem(PENDING_KEY, fromUrl); // survives a reload or the sign-in popup
      this.location.replaceState('/join'); // take the secret out of the address bar
    }
    this.token = fromUrl ?? sessionStorage.getItem(PENDING_KEY);

    if (!this.token || !TOKEN_FORMAT.test(this.token)) {
      this.state.set({ kind: 'invalid' });
      return;
    }

    await this.auth.ready;
    if ((await this.auth.idToken()) === null) {
      this.state.set({ kind: 'signed-out' });
      return;
    }
    await this.loadPreview();
  }

  protected async signIn(): Promise<void> {
    this.busy.set(true);
    this.actionError.set(null);
    try {
      await this.auth.signInWithGoogle();
      await this.loadPreview();
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        this.actionError.set(
          code === 'auth/popup-blocked'
            ? 'Your browser blocked the sign-in window. Allow pop-ups and try again.'
            : 'Sign-in didn’t work. Please try again.',
        );
      }
    } finally {
      this.busy.set(false);
    }
  }

  protected async loadPreview(): Promise<void> {
    if (!this.token) return;
    this.state.set({ kind: 'checking' });
    try {
      this.state.set({ kind: 'preview', preview: await this.sharing.lookup(this.token) });
    } catch (err) {
      if (isNotFound(err)) {
        sessionStorage.removeItem(PENDING_KEY);
        this.state.set({ kind: 'invalid' });
      } else {
        this.state.set({ kind: 'error', message: apiErrorMessage(err) });
      }
    }
  }

  protected async join(): Promise<void> {
    if (!this.token) return;
    this.busy.set(true);
    this.actionError.set(null);
    try {
      const { tripId } = await this.sharing.accept(this.token);
      sessionStorage.removeItem(PENDING_KEY);
      await this.router.navigate(['/trips', tripId], { replaceUrl: true });
    } catch (err) {
      this.actionError.set(apiErrorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }
}
