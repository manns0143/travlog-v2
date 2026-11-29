import { TestBed } from '@angular/core/testing';
import { AUTH_BACKEND, type AuthBackend, type AuthUser } from './auth-backend';
import { AuthService } from './auth.service';

const mann: AuthUser = { uid: 'u1', name: 'Mann', email: 'mann@example.com', photoUrl: null };

describe('AuthService', () => {
  let emit: (user: AuthUser | null) => void;

  beforeEach(() => {
    const backend: AuthBackend = {
      onChange: (callback) => {
        emit = callback;
        return () => {};
      },
      signInWithGoogle: vi.fn(async () => {}),
      signOut: vi.fn(async () => {}),
      idToken: vi.fn(async () => null),
    };
    TestBed.configureTestingModule({ providers: [{ provide: AUTH_BACKEND, useValue: backend }] });
  });

  it('is "checking" until the saved session is restored', async () => {
    const auth = TestBed.inject(AuthService);
    expect(auth.user()).toBeUndefined();

    emit(null); // no saved session
    await expect(auth.ready).resolves.toBeNull();
    expect(auth.user()).toBeNull();
  });

  it('follows sign-in and sign-out', async () => {
    const auth = TestBed.inject(AuthService);
    emit(null);
    await auth.ready;

    emit(mann);
    expect(auth.user()).toEqual(mann);

    emit(null);
    expect(auth.user()).toBeNull();
  });
});
