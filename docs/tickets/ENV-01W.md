# ENV-01W · Web skeleton

| | |
|---|---|
| Release | v0.1, wave 0 |
| Status | In progress |
| Lead | Opus 5.6 |
| Implementer | Web developer, Sonnet 5.6 |
| Depends on | Nothing |
| Base | `main` after this ticket is merged |
| Paths | `apps/web/**`, `.github/workflows/web.yml` |

## Goal

From a fresh clone, the web app installs, runs, and shows Today at `/` and Calendar at `/calendar`. Lint, types, tests and build all run in CI.

Read first: [Architecture](../ARCHITECTURE.md) section 3, [ADR 0003](../adr/0003-toolchain-and-repository-layout.md), and "For developers" in [Delivery](../DELIVERY.md).

## Before starting

`node --version` reports 24. If not, run `nvm use 24`. If that fails, stop and tell the lead. Do not stop any process you did not start.

## In scope

1. **Project.** Next.js 16.5.3 with the App Router, React 19, a `src` folder and npm. Commit-ready lockfile and an `.nvmrc` of `24`.
2. **TypeScript 5.9.3, pinned exactly.** Strict mode plus `noUncheckedIndexedAccess`. Do not accept a newer version: ADR 0003 explains why.
3. **Two routes.** `/` has the heading "Today" and `/calendar` has the heading "Calendar". A plain `nav` links them. Both work by keyboard.
4. **Folders.** `src/app` holds routes only. `src/features/today` and `src/features/calendar` hold the page content.
5. **Boundary lint rules.** `features/today` and `features/calendar` cannot import each other. `fetch` is banned everywhere except `src/api`, which does not exist yet.
6. **Tests.** Vitest with Testing Library, and Playwright in both Chromium and WebKit. The app runs on port 3100 (ADR 0003, Local ports). Set Playwright's `reuseExistingServer` to `false`, so it can never test another project's server.
7. **Prettier**, checked in CI.
8. **CI.** On pull requests and pushes to `main` that touch `apps/web/**`, `contracts/**` or the workflow, run every command below on Node 24.
9. **`apps/web/README.md`.** How to run and test. Half a page at most.

## Not in scope

Login, API calls, a generated client, data fetching libraries, PWA files, deployment. Visual design is deferred (CF-04): use plain HTML and minimal CSS Modules, with no Tailwind and no component library. Remove the starter template's sample content and images.

## Design notes

**Testing the lint rules.** Use ESLint's Node API in a Vitest test. Pass a snippet to `lintText` with a `filePath` inside the relevant folder and assert the expected error. No deliberately bad files are then needed in the source tree. Include one allowed case per rule, so a rule that rejects everything also fails.

**Server components are fine here** because these pages hold no private data. Later pages with private data must fetch in the browser. Architecture section 3 explains why.

## Acceptance

| # | Given | When | Then |
|---|---|---|---|
| 1 | The app is running | A visitor opens `/` | The heading "Today" is shown |
| 2 | The visitor is on Today | They reach the Calendar link by keyboard and press Enter | `/calendar` opens with the heading "Calendar" |
| 3 | A file in `features/today` importing from `features/calendar` | It is linted | An error is reported. The reverse is also an error |
| 4 | A file in `features/today` calling `fetch` | It is linted | An error is reported |
| 5 | A file in `src/api` calling `fetch` | It is linted | No error |
| 6 | A type error | `npm run typecheck` runs | It fails |
| 7 | A fresh clone | `npm ci` runs | It succeeds with no peer dependency errors |

Automate 1 to 5. Run 1 and 2 in both browsers. Demonstrate 6 and 7 by hand and include the output.

## Commands

```bash
cd apps/web && npm ci
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
```

## Return

The report described in [Delivery](../DELIVERY.md), plus the direct dependency list with versions. Do not commit.
