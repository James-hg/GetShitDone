# Web

The Next.js app. Today at `/`, Calendar at `/calendar` and Settings at
`/settings` share the navigation and need a login. `/login` and `/register` do
not, and have none. `/register` creates an account from an invitation link, then
logs in. Settings changes the time zone and manages categories. "Add event" on
Today and Calendar opens `/events/new`.

## Adding an event

- Each form makes one `Idempotency-Key` and sends it with every attempt, so that
  saving again after a lost connection saves nothing new.
- Dates and times are sent as chosen. The browser never converts between zones.
- The title is private: it stays in memory, never in the address or in storage.

## Sessions

- The signed-in pages show nothing until `GET /me` confirms the session, and ask
  again on each page. Without one they go to `/login?next=…`.
- Only a signed-in page reacts to `UNAUTHENTICATED`. Login and register never
  redirect because of it.
- Logging out, or losing the session, loads `/login` afresh, so nothing stays in
  memory.

## Server data

- TanStack Query holds what the server sent, in memory, inside the signed-in
  frame only. It is emptied when private content leaves the screen.
- Nothing is retried or refetched behind the person's back. A failed read offers
  "Try again".
- After a change the list is read again, so the screen shows only what the server
  confirmed. Query keys and calls live in the feature that uses them.

## Run

Needs Node 24, version 24.15 or later (`nvm use` reads `.nvmrc`).

```bash
npm ci
npm run dev    # http://localhost:4310
```

| Setting      | Default                 | Does                                                            |
| ------------ | ----------------------- | --------------------------------------------------------------- |
| `WEB_PORT`   | `4310`                  | Port for `dev`, `start` and the browser tests                   |
| `API_ORIGIN` | `http://localhost:8080` | Where `/api/*` is forwarded. `build` records it for `start` too |

## API client

All requests go through `src/api/client.ts`. Its types come from
[`contracts/openapi.yaml`](../../contracts/openapi.yaml).

```bash
npm run api:generate   # after a contract change; never edit schema.d.ts by hand
npm run api:check      # fails if schema.d.ts is out of date; CI runs it
```

## Test

```bash
npm run format:check   # npm run format fixes it
npm run lint
npm run typecheck
npm test               # unit tests and lint rule tests
npm run build
npm run test:e2e       # builds, then tests Chromium and WebKit
```

Before the first end-to-end run: `npx playwright install chromium webkit`.

The browser tests run against `e2e/stub-api.mts`, not the real API. They need
ports 4310 (or `WEB_PORT`) and 4390 free. They leave a build that forwards to
the stub, so run `npm run build` again before `npm start`.

## Layout

- `src/app` holds routes only. Pages under `(with-nav)` need a login and show
  the navigation.
- `src/features/session` holds that frame and the login and logout calls.
  `src/features/forms` holds what the forms share.
- `src/features/events` holds the form for a new event, its link and its
  "saved" message. `src/features/occurrences` holds the key of the queries for
  what appears on a date.
- `src/features/<name>` holds page content. `today` and `calendar` cannot import each other.
- `fetch` is allowed only in `src/api`.
