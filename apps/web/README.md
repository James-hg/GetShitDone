# Web

The Next.js app. It has two pages: Today at `/` and Calendar at `/calendar`.

## Run

Needs Node 24, version 24.15 or later (`nvm use` reads `.nvmrc`).

```bash
npm ci
npm run dev    # http://localhost:4310
```

## Test

```bash
npm run format:check   # npm run format fixes it
npm run lint
npm run typecheck
npm test               # unit tests and lint rule tests
npm run build
npm run test:e2e       # builds, then tests Chromium and WebKit; port 4310 must be free
```

Before the first end-to-end run: `npx playwright install chromium webkit`.

## Layout

- `src/app` holds routes only.
- `src/features/<name>` holds page content. `today` and `calendar` cannot import each other.
- `fetch` is allowed only in `src/api`, which arrives with the API client.
