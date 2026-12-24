import { firebaseConfig } from './firebase.config';

// End-to-end tests only (`ng serve --configuration e2e`): fake sign-in, API answered by the tests.
export const environment = {
  apiUrl: 'http://localhost:4300/e2e-api',
  fakeAuth: true,
  sentryDsn: '',
  firebase: firebaseConfig,
};
