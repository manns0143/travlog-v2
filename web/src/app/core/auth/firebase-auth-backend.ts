import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { environment } from '../../../environments/environment';
import type { AuthBackend, AuthUser } from './auth-backend';

function toAuthUser(user: User): AuthUser {
  return {
    uid: user.uid,
    name: user.displayName,
    email: user.email,
    photoUrl: user.photoURL,
  };
}

export function createFirebaseAuthBackend(): AuthBackend {
  const app = getApps().length ? getApp() : initializeApp(environment.firebase);
  const auth = getAuth(app);

  return {
    onChange: (callback) =>
      onAuthStateChanged(auth, (user) => callback(user ? toAuthUser(user) : null)),

    async signInWithGoogle() {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' }); // always show the account picker
      await signInWithPopup(auth, provider);
    },

    signOut: () => signOut(auth),

    idToken: async () => (auth.currentUser ? auth.currentUser.getIdToken() : null),
  };
}
