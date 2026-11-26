/** Who the caller is, after their sign-in token has been checked. */
export interface VerifiedIdentity {
  uid: string;
  email: string | null;
  name: string | null;
  picture: string | null;
}

/** Checks a sign-in token. Resolves with the identity, or rejects if the token is bad. */
export type TokenVerifier = (idToken: string) => Promise<VerifiedIdentity>;
