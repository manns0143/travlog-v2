# Travlog

A shared trip planner and travel journal for small groups. Plan a trip day by day on a map, pin places together in real time, and keep using it with no signal.

**Live:** https://travlog-web.onrender.com (sign in with Google). The API runs on a free plan that sleeps when idle, so the first open can take about a minute.

<!-- TODO(B14): demo GIF here -->

## What it does

- **Journal globe:** visited countries are shaded by how often you've been. A trip that's on now, or starts within 14 days, opens straight to today.
- **Itinerary:** days, stops, flights and road lines on Google Maps, editable by everyone with access.
- **Together, live:** shared pins and checklists sync across phones in real time. Each trip has owner, editor and viewer roles, and people join through expiring invite links.
- **Places:** search the trip and Google together, see photos, reviews and opening hours, and compare walking, car and motorbike times for several routes at once.
- **Offline:** trips you've opened stay readable with no signal, and checklist changes made offline are sent when you reconnect.
- **Export:** share a trip as text, or print it to PDF. Installable on iPhone and Android as an app.

## Built with

| Part    | Tech                                                                                   |
| ------- | -------------------------------------------------------------------------------------- |
| Web     | Angular 22 (standalone, zoneless, signals), PWA, Google Maps JavaScript API, d3 globe  |
| API     | Node 26 + Express 5 in TypeScript, Mongoose, zod, Socket.IO, pino                      |
| Data    | MongoDB Atlas                                                                          |
| Sign-in | Firebase Authentication (Google). Roles and invites live in our own API                |
| Google  | Places API (New) and Routes API, always through the API                                |
| Quality | Vitest, Supertest, mongodb-memory-server, Playwright, ESLint, Prettier, GitHub Actions |
| Ops     | Render (static site + web service), Sentry, structured logs with request ids           |

## Architecture

```mermaid
flowchart LR
  subgraph Phone["Phone or browser: Angular PWA"]
    UI["Pages and signals"] --> INT["HTTP interceptors: outbox, offline, auth"]
    INT --> IDB[("IndexedDB: saved trips and outbox")]
  end
  UI -->|"Google sign-in"| FB["Firebase Auth"]
  INT -->|"HTTPS with ID token"| API
  UI <-->|"Socket.IO live sync"| API
  subgraph Render["Render"]
    API["Express API: rate limit, auth, trip role, validation, service, repository"]
  end
  API --> DB[("MongoDB Atlas")]
  API -->|"per-user and monthly caps"| G["Google Places and Routes"]
  UI -->|"map key served by the API"| GM["Google Maps JS"]
  API -.->|"errors"| S["Sentry"]
```

The browser never holds a Google server key and never talks to the database. Every request is checked in the same order: who you are (Firebase token), whether you're on this trip, and what your role allows. Details are in [docs/architecture.md](docs/architecture.md).

## Engineering highlights

- **Authorization in one place:** a single permissions matrix, shared by the API and the UI, decides what owners, editors and viewers can do. People outside a trip get the same 404 whether it exists or not.
- **Live sync that survives phones:** iOS silently drops connections of backgrounded apps, so the client reconnects and re-fetches when the app comes back, instead of trusting the socket.
- **Offline first where it matters:** responses are saved to IndexedDB behind an Angular interceptor. Checklist edits made offline go into an outbox that replays them in order and reports conflicts.
- **A ₹0 Google bill by design:** every Google call goes through the API, which enforces per-user daily and global monthly caps at 90% of Google's free allowance, using atomic database updates.
- **Hardening:** strict validation that refuses unknown fields, a validation audit test (junk input never causes a 500), rate limits, a Content Security Policy (securityheaders.com grade A), request ids from browser to logs to Sentry, and a test that fails if any query stops using an index.

## Testing

| Layer      | How                                                                                              | Tests |
| ---------- | ------------------------------------------------------------------------------------------------ | ----- |
| API        | Vitest + Supertest against a real in-memory MongoDB and real sockets                             | 168   |
| Web        | Vitest (jsdom)                                                                                   | 155   |
| End to end | Playwright at iPhone (WebKit) and Android (Chromium) sizes, with a fake sign-in and a mocked API | 10    |

Every push runs two GitHub Actions jobs: format, lint, typecheck, unit tests and build, then end-to-end. Render deploys only after CI passes.

Lighthouse (mobile): Performance 73 · Accessibility 96 · Best Practices 96 · SEO 100

## Run it locally

You need Node 26 (see `.nvmrc`), a MongoDB database (Atlas free tier works), and a Firebase project with Google sign-in. Google keys are optional: without them the Google features are switched off.

```bash
git clone https://github.com/manns0143/travlog-v2.git
cd travlog-v2
npm ci
cp api/.env.example api/.env    # then fill in your own values
npm run dev:api                 # http://localhost:3000
npm run dev:web                 # http://localhost:4200
```

The web app's Firebase settings are in `web/src/environments/firebase.config.ts`.

| Command                              | What it runs                                                             |
| ------------------------------------ | ------------------------------------------------------------------------ |
| `npm test`                           | API and web unit tests                                                   |
| `npm run e2e`                        | Playwright (first time: `npx -w web playwright install chromium webkit`) |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript                                                      |

## Project layout

```
api/src     routes → services → repositories → models, plus middleware, live sync, Google client, usage limits
web/src     pages, components, core (auth, offline, live, maps, globe, PWA)
shared/src  types and rules used by both sides
docs        architecture and decision records
```

## Decisions

Short records of the main trade-offs, and when to revisit them:

1. [One API instance, in-memory rate limits and live rooms](docs/adr/0001-single-instance.md)
2. [A Content Security Policy allowlist that Google Maps can live with](docs/adr/0002-csp-allowlist.md)
3. [Offline reading in the app, not in the service worker](docs/adr/0003-offline-in-app.md)
4. [The offline outbox covers checklist lines only](docs/adr/0004-outbox-scope.md)
5. [Every Google call goes through the API, with atomic caps](docs/adr/0005-google-usage-limiter.md)
6. [Expensive Google calls happen only on tap](docs/adr/0006-google-on-tap.md)
7. [Route lines are cached for 30 days](docs/adr/0007-route-line-cache.md)

## Costs and privacy

- **₹0 a month:** Render free tier, MongoDB Atlas free tier, Firebase Spark, and Google usage capped below the free allowances by the API.
- **No analytics.** Logs never include sign-in tokens. Sentry receives errors only, with no user details, cookies, request bodies or IP addresses.

## Background

Version 1 was a single-trip map built in a week for a group trip in November 2026: a static site with Firebase and a Cloudflare Worker. Version 2 is a rebuild as a full-stack app with accounts, roles, offline support and tests. The group trip was imported from version 1 by a one-off script.
