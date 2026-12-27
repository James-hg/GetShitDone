# ADR 0004: One origin for web and API

**Status:** accepted by James · 27 December 2026 · Tickets ARCH-08, ARCH-12 · Drafted by Opus 5.6

Astra 6.3 has not reviewed this.

## Context

The delegated plan puts the web app on `plan.example.com` (Vercel) and the API on `api.example.com` (Render). The browser calls the API directly, and the login cookie belongs to the API host.

Safari limits that arrangement, and so do iPhone browsers built on the same engine, WebKit. WebKit treats a subdomain as disguised tracking when its DNS alias points to a different provider than the page's own, and [caps cookies set in its responses at 7 days](https://webkit.org/tracking-prevention/). Our two hosts match that definition exactly. People would be logged out of the iPhone app every week, although persistent login is a Foundation requirement.

WebKit exempts installed Home Screen apps from a similar limit on script-written storage. It does not say that they are exempt from this one.

## Decision

The browser talks only to `plan.example.com`. Next.js forwards `/api/*` to the API through a rewrite rule. The two apps are still built and deployed separately, so CF-05 is unchanged.

```text
Before:  browser ──► plan.example.com   (pages)
         browser ──► api.example.com    (data, cookie capped at 7 days)

After:   browser ──► plan.example.com ──► pages
                                      └─► /api/* forwarded to the API
```

## Alternatives

| Alternative | Why not |
|---|---|
| Keep two hosts and renew the cookie on every visit | Anyone away for a week is still logged out, and it depends on how Safari's rule behaves in future |
| Keep a login token in browser storage | Any injected script could read it. An `HttpOnly` cookie cannot be read by scripts |
| Serve the web app from Spring Boot | Pages would wait for the sleeping free API to wake, about a minute |

## Consequences

**Gains**

- The login cookie lasts as long as we choose.
- No cross-origin (CORS) configuration, and no extra permission request before each change.
- Local development has the same shape as production.

**Costs**

- API traffic passes through Vercel, adding a small delay and counting toward its free limits.
- Vercel can technically see API traffic, including private items.
- The Next.js server now receives the login cookie. Private data must still be fetched in the browser, so that it is never rendered into a page that could be cached.
- Vercel stops waiting after 120 seconds. The API wakes in about one minute, which fits.

**To verify in OPS-01:** cookies survive the forwarding on the real hosts, and an iPhone login lasts longer than 7 days.
