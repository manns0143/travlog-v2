import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { startSentry } from './app/core/sentry-error-handler';

bootstrapApplication(App, appConfig)
  .then(() => startSentry())
  .catch((err) => console.error(err));
