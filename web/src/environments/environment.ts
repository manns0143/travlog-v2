import { firebaseConfig } from './firebase.config';

// Production (used by `ng build`).
export const environment = {
  apiUrl: 'https://travlog-api.onrender.com',
  fakeAuth: false,
  firebase: firebaseConfig,
};
