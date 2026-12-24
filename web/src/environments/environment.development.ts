import { firebaseConfig } from './firebase.config';

// Local development (used by `ng serve`).
export const environment = {
  apiUrl: 'http://localhost:3000',
  fakeAuth: false,
  sentryDsn: '',
  firebase: firebaseConfig,
};
