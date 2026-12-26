# Architecture

## 1. The pieces

| Piece    | Runs on                                           | Job                                                                           |
| -------- | ------------------------------------------------- | ----------------------------------------------------------------------------- |
| Web app  | Render static site                                | Angular PWA: every screen, the map, the globe, offline storage                |
| API      | Render web service (Node 26)                      | Express REST API + Socket.IO on the same server                               |
| Database | MongoDB Atlas                                     | Users, trips, stops, pins, notes, invites, cached route lines, usage counters |
| Sign-in  | Firebase Authentication                           | Google sign-in only. Everything else about a user lives in our database       |
| Google   | Places API (New), Routes API, Maps JavaScript API | Search, place details, travel times, road lines, the map                      |
| Errors   | Sentry                                            | Unexpected errors from the API and the web app                                |

The repository is one npm workspace with `api`, `web` and `shared`. `shared` holds the types and rules both sides use, such as the permissions matrix and date helpers. The API runs TypeScript directly (Node strips the types), so it has no build step.

## 2. How a request is handled

Every API request goes through the same chain:

1. **Security headers and CORS:** only the web app's origin may call the API.
2. **Request id:** each request gets an id. It's written in every log line, returned in the `X-Request-Id` header, and attached to any error sent to Sentry, so a problem seen in the browser can be traced to the exact log line.
3. **Rate limit:** 300 requests a minute per IP, 60 of them writes. `/health` is exempt.
4. **Body size limit:** 100 KB.
5. **`requireAuth`:** verifies the Firebase ID token (signature, expiry, project).
6. **`loadUser`:** finds our user for that Firebase account.
7. **`loadTrip`:** checks the trip id's format, loads the trip and finds the caller's membership. A trip that doesn't exist and a trip you're not on both return the **same 404**, so ids can't be probed.
8. **`requireTripPermission(action)`:** checks the action against the permissions matrix (owner / editor / viewer).
9. **Validation:** a strict zod schema. Wrong types and **unknown fields** are refused with a 400, so a client can't slip in fields such as `members` or `createdBy`.
10. **Service → repository → Mongoose model.**

Known errors become a clear JSON error with the right status. Anything unexpected becomes `500 {"error":"internal","requestId":"…"}` and is reported to Sentry.

## 3. Accounts, roles and invites

- Firebase proves **who** you are; the API decides **what** you can do. The API verifies tokens with only the Firebase project id, so it holds no Firebase secret.
- Each trip stores its members with a role. **Owners** manage people, invites and deletion; **editors** change the plan, pins and notes; **viewers** read. Only the person who created a pin can edit it; the owner can also delete it.
- **Invite links** carry a random 32-byte token. Only its SHA-256 hash is stored, links expire after 7 days (a TTL index removes them), and the owner can revoke them.
- The UI uses the same matrix to hide buttons, but the API is what enforces it.

## 4. Live sync

- Socket.IO runs on the API server. The Firebase token is checked when the socket connects, and joining a trip's room checks membership, the same way HTTP does.
- After a successful write, the service publishes an event, and the server sends it to that trip's room only. When someone is removed from a trip, their socket leaves the room immediately and they're told they've lost access.
- **Phones:** iOS suspends background pages and silently drops their sockets, so the connection can look alive while events are lost. The client doesn't trust it. Whenever the app returns after more than a few seconds away, or the network comes back, it opens a fresh socket, rejoins, and re-fetches the trip (a "resync").

## 5. Offline reading

- An HTTP interceptor tries the network first. When the network fails, it serves the last saved copy from IndexedDB and records when it was saved, so a small pill can say _"Offline · saved 5 min ago"_.
- The app saves the trips you open, and also prepares trips that start within 14 days (at most 3), so they're there before you board.
- **Signing out wipes everything saved.**
- Why this lives in the app, not the service worker: [ADR 0003](adr/0003-offline-in-app.md).

## 6. The outbox (changes made offline)

- Only checklist lines can be changed offline: add, tick, edit and delete. Why: [ADR 0004](adr/0004-outbox-scope.md).
- Each change is queued in IndexedDB and shown immediately, using a temporary id. Queued changes are folded together: adding a line and then deleting it leaves nothing to send.
- When the connection returns, the queue is sent **one change at a time, in order**. The requests are marked so the interceptors don't queue them again. A change that can no longer apply, such as ticking a line someone else deleted, is dropped, and the user is told.

## 7. Google, within the free allowance

- Every Places and Routes call goes through the API using a server key the browser never sees. The browser's Maps key is handed out by the API, and each hand-out counts as a map load.
- **The usage limiter:** before each Google call, the API adds 1 to a per-user daily counter and a global monthly counter in one atomic `findOneAndUpdate` that only succeeds while the counter is below its cap. Two requests at the same moment can't both slip past the cap. The caps sit at 90% of Google's free monthly allowance for each kind of call (`api/src/usage/limits.ts`). When a cap is reached, the feature says so, and the rest of the app keeps working.
- **Fewer calls to begin with:**
  - Autocomplete waits for 3 letters and a pause in typing, and uses session tokens.
  - Photos, reviews, hours and "more results" load only when tapped ([ADR 0006](adr/0006-google-on-tap.md)).
  - Compare results are reused for 10 minutes.
  - Road lines are stored for 30 days ([ADR 0007](adr/0007-route-line-cache.md)).

## 8. Data

| Collection | Notes                                                                            |
| ---------- | -------------------------------------------------------------------------------- |
| users      | Firebase uid (unique), name, home country, visited countries                     |
| trips      | destination, dates, members with roles                                           |
| stops      | indexed by trip, date and order. Undated stops are allowed ("not scheduled yet") |
| pins       | soft-deleted for Undo; a TTL index removes them a day later                      |
| notes      | checklists, with their lines embedded                                            |
| invites    | token hash (unique), expiry with a TTL index                                     |
| routeLines | cached road lines; a TTL index expires them                                      |
| usage      | counters by scope, kind and period (unique)                                      |

A test runs `explain()` on every query the app makes and fails on any full-collection scan (`COLLSCAN`).

## 9. Errors and logs

- **Logs:** pino JSON logs on Render, with the request id. Sign-in tokens are redacted, and health checks aren't logged.
- **Sentry:** errors only (no tracing), with no user info, cookies or request bodies. API errors carry the request id. The web SDK loads after the first screen, so it doesn't slow start-up.

## 10. Security, in one list

- HTTPS everywhere, with HSTS.
- A Content Security Policy that allowlists Google, Firebase, the API and Sentry ([ADR 0002](adr/0002-csp-allowlist.md)). No framing, no plugins, and a strict referrer policy.
- Strict validation, the same 404 for "not found" and "not yours", rate limits and body limits.
- Secrets only in environment variables, never in the repository. The Firebase web key is public by design, and it's restricted to the app's own sites.

## 11. Limits, by design

- **One API instance:** rate limits and live rooms live in memory ([ADR 0001](adr/0001-single-instance.md)).
- **Free-tier sleep:** the API sleeps when idle. The web app hides most of the wait with saved data and a wake-up call as soon as it opens.
