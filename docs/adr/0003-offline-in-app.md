# ADR 0003 · Offline reading in the app, not in the service worker

**Status:** Accepted · December 2026

## Context

Angular's service worker can cache API responses ("data groups"). Travlog's API needs a fresh sign-in token on every request, and its data is personal.

## Decision

Keep the service worker for the app's files only. Save API responses in IndexedDB from an Angular HTTP interceptor: network first, falling back to the saved copy when the network fails.

## Why not the service worker

- An expired token fails inside the app before a request ever reaches the service worker, so the cached copy would never be used.
- The service worker can't tell the page that it served an old copy, and the app needs that to show "Offline · saved 5 min ago".
- Saved data must be wiped on sign-out, which is easy from the app and awkward from the service worker.

## Consequences

- **Good:** offline behaviour is plain TypeScript, unit-tested like the rest of the app. The app controls what's saved (opened trips, plus trips starting within 14 days).
- **Bad:** we wrote and maintain our own small cache layer.
