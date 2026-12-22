import { InjectionToken } from '@angular/core';
import { createFirebaseAuthBackend } from './firebase-auth-backend';
import { environment } from '../../../environments/environment';
import { createFakeAuthBackend } from './fake-auth-backend';

/** The signed-in person, as the app sees them. */
export interface AuthUser {
  uid: string;
  name: string | null;
  email: string | null;
  photoUrl: string | null;
}

/** Everything the app needs from a sign-in provider. Firebase in the app, a fake in tests. */
export interface AuthBackend {
  /** Calls back now with the restored session (or null), then on every sign-in/out. */
  onChange(callback: (user: AuthUser | null) => void): () => void;
  signInWithGoogle(): Promise<void>;
  signOut(): Promise<void>;
  /** A fresh ID token (renewed automatically when close to expiry), or null when signed out. */
  idToken(): Promise<string | null>;
}

export const AUTH_BACKEND = new InjectionToken<AuthBackend>('AUTH_BACKEND', {
  providedIn: 'root',
  factory: () => (environment.fakeAuth ? createFakeAuthBackend() : createFirebaseAuthBackend()),
});
