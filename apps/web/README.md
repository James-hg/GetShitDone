# Web

The Next.js app. Today at `/` and Calendar at `/calendar` share the navigation.
`/register` creates an account from an invitation link and has none.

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

- `src/app` holds routes only. Pages under `(with-nav)` show the navigation.
- `src/features/<name>` holds page content. `today` and `calendar` cannot import each other.
- `fetch` is allowed only in `src/api`.
