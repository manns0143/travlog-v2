import type { AuthBackend, AuthUser } from './auth-backend';

const KEY = 'travlog.e2eUser';

/** End-to-end tests only: "signs in" instantly, no Google, no network. */
export function createFakeAuthBackend(): AuthBackend {
  const listeners = new Set<(user: AuthUser | null) => void>();
  const read = (): AuthUser | null => {
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? 'null') as AuthUser | null;
    } catch {
      return null;
    }
  };
  const emit = () => listeners.forEach((l) => l(read()));

  return {
    onChange(callback) {
      listeners.add(callback);
      queueMicrotask(() => callback(read()));
      return () => listeners.delete(callback);
    },
    async signInWithGoogle() {
      const user: AuthUser = {
        uid: 'e2e-owner',
        name: 'Test Owner',
        email: 'owner@example.com',
        photoUrl: null,
      };
      localStorage.setItem(KEY, JSON.stringify(user));
      emit();
    },
    async signOut() {
      localStorage.removeItem(KEY);
      emit();
    },
    idToken: async () => (read() ? 'e2e-token' : null),
  };
}
