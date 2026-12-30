# Web

The Next.js app. Today at `/`, Calendar at `/calendar` and Settings at
`/settings` share the navigation and need a login. `/login` and `/register` do
not, and have none. `/register` creates an account from an invitation link, then
logs in. Settings changes the time zone and manages categories. "Add event" on
Today and Calendar opens `/events/new`, and an event opens `/events/{id}`.

## Adding an event

- Each form makes one `Idempotency-Key` and sends it with every attempt, so that
  saving again after a lost connection saves nothing new.
- Dates and times are sent as chosen. The browser never converts between zones.
- The title is private: it stays in memory, never in the address or in storage.

## Changing and deleting

- Selecting an event opens `/events/{id}`. The event is read once, as the page
  opens. The address says which page and week it was opened from, in fixed words
  and a date.
- Only the fields that differ are sent, with the `version` from the body in
  `If-Match`. After a 412 the page reads the event again and shows what differs.
- What was sent without an answer counts as changed until the server answers,
  even if the old text has been typed again.
- The latest change or deletion can be undone from a message held by the
  signed-in frame. Events, categories and the open event are then read again.

## Today and the week

- Both read `GET /occurrences` for the dates they show, in the device's zone.
  The date and the zone are read again at midnight and when the page is shown.
- A time on screen is the clock reading the server wrote. It is never passed to
  `Date` or `Intl` with a zone. Days and weeks are worked out from dates alone.
- An event whose own zone read differently shows both times.
- Calendar shows one week from Monday, named by `?week=`. A window 64rem or
  wider has a grid of days against hours; a narrower one has a list by day. Both
  are the same seven lists, for screen readers too.
- The grid opens at 08:00, or earlier for an event that starts earlier on a day
  shown. The end of one that began the day before does not count.
- Unlike Settings, what these two pages show is read again when the window gets
  focus. The last answer stays on screen meanwhile.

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
- Nothing is retried. Only Today and Calendar refetch on focus, so that nothing
  changes under a form. A failed read offers "Try again".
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
ports 4310 (or `WEB_PORT`) and 4390 (or `STUB_PORT`) free. They leave a build that forwards to
the stub, so run `npm run build` again before `npm start`.

## Layout

- `src/app` holds routes only. Pages under `(with-nav)` need a login and show
  the navigation.
- `src/features/session` holds that frame and the login and logout calls.
  `src/features/forms` holds what the forms share.
- `src/features/events` holds the form for a new event, its link and its
  "saved" message. `src/features/occurrences` holds what Today and Calendar read
  through, and how one event is shown. `src/features/events` also holds an event's
  own page. `src/features/undo` holds the Undo message. `src/features/dates` holds date and time
  arithmetic and the device's today.
- `src/features/<name>` holds page content. `today` and `calendar` cannot import each other.
- `fetch` is allowed only in `src/api`.
