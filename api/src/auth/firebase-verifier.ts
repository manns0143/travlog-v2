import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import type { TokenVerifier } from './identity.ts';

/**
 * Real verifier: checks Google's signature, expiry and audience on a Firebase ID token.
 * Only the project ID is needed; no service-account key.
 */
export function createFirebaseVerifier(projectId: string): TokenVerifier {
  const app = getApps()[0] ?? initializeApp({ projectId });
  const auth = getAuth(app);

  return async (idToken) => {
    const decoded = await auth.verifyIdToken(idToken);

    // We only offer Google sign-in, so refuse anything else
    if (decoded.firebase.sign_in_provider !== 'google.com') {
      throw new Error(`unsupported sign-in provider: ${decoded.firebase.sign_in_provider}`);
    }

    const name: unknown = decoded['name'];
    return {
      uid: decoded.uid,
      email: decoded.email ?? null,
      name: typeof name === 'string' ? name : null,
      picture: decoded.picture ?? null,
    };
  };
}
