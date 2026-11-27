import { Injectable, inject, signal } from '@angular/core';
import { AUTH_BACKEND, type AuthUser } from './auth-backend';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly backend = inject(AUTH_BACKEND);
  private readonly state = signal<AuthUser | null | undefined>(undefined);

  /** undefined = still checking, null = signed out, otherwise the signed-in user. */
  readonly user = this.state.asReadonly();

  /** Resolves once the saved session (if any) has been restored. */
  readonly ready: Promise<AuthUser | null>;

  constructor() {
    let resolveReady: (user: AuthUser | null) => void = () => {};
    this.ready = new Promise((resolve) => (resolveReady = resolve));

    this.backend.onChange((user) => {
      this.state.set(user);
      resolveReady(user);
    });
  }

  signInWithGoogle(): Promise<void> {
    return this.backend.signInWithGoogle();
  }

  signOut(): Promise<void> {
    return this.backend.signOut();
  }

  idToken(): Promise<string | null> {
    return this.backend.idToken();
  }
}
