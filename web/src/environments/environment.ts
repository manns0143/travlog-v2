import { firebaseConfig } from './firebase.config';

// Production (used by `ng build`).
export const environment = {
  apiUrl: 'https://travlog-api.onrender.com',
  fakeAuth: false,
  sentryDsn:
    'https://ccabb3ac4e32d7eceb3756c36af1639f@o4512657117020160.ingest.us.sentry.io/4512657156866048',
  firebase: firebaseConfig,
};
