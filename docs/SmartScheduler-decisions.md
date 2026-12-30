# SmartScheduler · Smart Habit
Decision register and release tracker · 17 December 2026

CF-06a–r accepted explicitly. CF-07 and the remaining MVP sections use delegated defaults from this review. These are planning decisions. No application code, deployment or successful tests are implied. Historical references below are selective. Keep unquoted historical IDs reserved.

## Changes since 17 December

This file is the living register. Later entries override the text below.

| Date | Change | Record |
|---|---|---|
| 23 Dec 2026 | **ARCH-01 accepted by James.** Five modules, layer rules and boundary tests | [ADR 0001](adr/0001-module-and-dependency-boundaries.md) |
| 23 Dec 2026 | **Accepted by James:** a saved 09:00 item stays at 09:00 local time when clock rules change. Amends "retaining source IANA zone and instant" in P07, P09, P12/P12a | [ADR 0002](adr/0002-local-time-is-the-record.md) |
| 27 Dec 2026 | **Accepted by James:** wave 1 design for invitations, login and sessions. Replaces `GET /auth/csrf`, and adds password reset by one-time link to ID-02 | [Design](design/wave-1-accounts.md) |
| 27 Dec 2026 | **Accepted by James:** the browser reaches the API through the web app's address. Amends the cookie host in CF-07 and MVP-16 | [ADR 0004](adr/0004-one-origin-for-web-and-api.md) |
| 29 Dec 2026 | **Accepted by James:** wave 3 design for the first event. Week is a list on phones and our own grid on wider screens, events add on their own page, other time zones show both times, overlaps are allowed | [Design](design/wave-3-first-event.md) |
| 30 Dec 2026 | **Accepted by James:** wave 4 design for everyday editing. Events delete at once with Undo, edits made from an old version are refused, reminders appear in the calendar without notifying, dragging is for a mouse only | [Design](design/wave-4-everyday-editing.md) |
| 23 Dec 2026 | Lead decision: toolchain and repository layout (ARCH-03) | [ADR 0003](adr/0003-toolchain-and-repository-layout.md) |
| 23 Dec 2026 | **Set by James:** two Sonnet 5.6 developers. Opus 5.6 and Astra 6.3 are the technical leads. Commits credit James only | [Delivery](DELIVERY.md) |

Current status of every v0.1 ticket is in the [backlog](BACKLOG.md).

## 1. Master decision register

### Confirmed foundation

- P01, P08, P14–16. Private accounts for individual users, English first, all personal activities. Use the existing domain. Zero additional spend is now a constraint. No paid upgrades, usage billing or trial dependencies.
- P02/P02a, P03. Calendar first, browser and installable PWA including iPhone. One independently deployed Java scheduling worker in v0.3. Three interchangeable workers after v1.0.
- P07, P09, P12/P12a. Today replaces the weekly homepage. Calendar opens in Week starting Monday. Render timed events in the device zone, retaining source IANA zone and instant. Dates stay dates.
- CF-05a–j in order. Modular Spring Boot monolith, Git monorepo, REST, Spring Security server sessions, JPA, Flyway, Compose, backend authority, separate deployments, versioned scheduler integration. Next.js/TypeScript frontend and PostgreSQL.
- CF-06a–j in order. Unified items, type validation, rules plus exceptions, UUIDs, owner isolation, zone-aware times, optimistic locking, transactional constraints, Flyway, no future tables.
- CF-06k–r in order. 18 logical tables, server expansion, occurrence-level state, independent sleep and availability, revocable ICS secrets, query indexes, relationship-aware deletion and undo, shared Today/Calendar source.
- P05, MVP-06d, W24. Rolling 28 calendar days partitioned by Monday weeks, including partial weeks. This replaces four fixed chunks. The worker's Global Distributor budgets weekly effort before placing sessions. Count earlier work and locked time once. Inspect the last full week's capacity without allocating outside the horizon.
- C01. Enforce correctness, then hard constraints. Compare feasible results lexicographically by deadline shortfall, priority, personal targets, preferred weekly effort, daily workload balance, discretionary free time, session lengths and gaps, then lunch. Break ties by Balanced, Finish Early or Preserve Free Time preferences, then stability. Allow identical proposals. Explain shortfalls and require explicit atomic acceptance.
- A01–A13a. Daily 09:00–23:00 eligibility including weekends, independent 23:00–08:00 sleep, manual travel, optional protected gaps, no automatic buffer. Later suggest 30–45 minutes of lunch between noon and 15:00 and a configurable seven-hour productive maximum. Warn without forcing repairs.
- T27, T29–T35, T31a. Linked occurrence cutoffs, strict and preferred quotas, explicit response to event changes, separate planned and actual effort, optional approved catch-up, carryover off. Early completion releases flexible work while preserving history. Support ongoing activities and finite tasks with or without deadlines.
- G17/G18, P05a. No embedded AI. Generate an external prompt, accept versioned JSON, reject cycles, duplicate imports, invalid budgets and exact allocations. Preview and edit before atomic import. Preserve manual entry. Target v0.5 provisionally.

### Delegated decisions for this review

| ID | Decision and user-visible effect |
|---|---|
| MVP-07 / W03 revision | Supersede waking all workers on app open. Submit only on generation or necessary repair. Persist a unique request key, input revision and immutable scheduling snapshot in PostgreSQL. Wake a separate Java HTTP service with an authenticated request. Claim atomically with a lease and fencing token. Heartbeat, reclaim expired leases and cap at three attempts. Recheck pending jobs on active planner requests. Reject late results. Failed jobs leave the accepted plan intact. |
| MVP-08 / P06a | Apply ordinary edits immediately. For a conflict, show affected work, offer one minimal local repair or broader three-strategy replanning. Preserve unrelated and locked sessions. Require approval for disruptive changes. Keep the last three strategy drafts and edits for seven days, flag stale inputs and require regeneration before acceptance. |
| MVP-09 / U31 / A13a | In-app reminders first. Later opt-in Web Push on supported installs. Schedule one authenticated external morning check per configured zone at 05:00 local, deduplicate by account and local date, and catch up on open. Recompute UTC triggers across DST. Suppress dismissed warnings until risk worsens. Never guarantee delivery while closed. |
| MVP-10 / U32 | Progress is optional and saves immediately. Unknown stays unknown. Evening Wind-Down reviews today, remaining effort, tomorrow and preparation, then sleep and final changes. Repair only affected work. No mandatory nightly run. |
| MVP-11 / A04 | Dedicated Focus page opened from Today, Calendar or a task. Default opt-in 50/10, customizable, optional licensed lo-fi. Persist start, phase, pause and remaining time. Recompute from timestamps on resume. A compact timer follows navigation and shows the next event. Confirm productive minutes before crediting work. Breaks consume time only. Native iPhone Live Activities and a possible Mac menu-bar companion are optional post-MVP work. |
| MVP-12 | Desktop left sidebar, mobile bottom bar, header Settings. Today and Calendar only in v0.1. Add Tasks & Projects in v0.2. Focus is a supporting route. Use selectable inputs, drag/resize and equivalent tap and keyboard actions, immediate edits, scoped recurrence changes and safe undo. Keep visual styling deferred. |
| MVP-13 | See CF-07 for the release contract. Later model a finite goal as a project with a measurable outcome, milestones and tasks sharing one weekly budget. A habit uses recurring weekly effort. Show remaining effort, next action and progress from reported work. Changing a target previews affected sessions. Avoid a separate goals hierarchy. |
| MVP-14 | Allowlist plus single-use invitation proof to prevent claiming another approved address. Email/password first. Add verified Google subject later, retain password access and require recent authentication to link. Scope all reads, writes, feeds and jobs. Restrict worker access to scheduling inputs and proposals. Revoke credentials on deletion and reject orphan results. |
| MVP-15 | Gate releases on account isolation, stale edits, persistence after restart, restore testing, DST, exception moves, cancellation, mobile accessibility, iPhone installation and feed revocation. Later inject worker crashes and duplicate jobs. Require zero invalid accepted allocations. Measure cold and warm p50/p95 separately on a documented workload before setting latency targets. |
| MVP-16 | Personal use only. Proposed hosts are plan and api subdomains of the existing domain. Vercel Hobby frontend, Render Free API, Neon Free PostgreSQL. Later use a second sleeping Render web service for the Java worker and a small external cron trigger for morning checks. No keep-alives. Avoid frequent database polling. Track shared hours, storage, compute and transfer. Pause generation before exhausting shared hours. If insufficient, run the worker locally with Compose on demand. Cloud generation can be unavailable. Never upgrade automatically. |
| MVP-17 | Subscribe once in Apple Calendar via private read-only ICS. Publish saved items and accepted sessions only. Refresh is client-controlled. Rotate or revoke in Settings. No two-way edits or manual export. |

### Release sequence and scope inventory

v0.1 Calendar Foundation → v0.2 tasks, projects and goals → v0.3 distributed scheduling → remaining features in increments → v1.0 tested and deployed. No worker, goals, Focus or intelligent scheduling in v0.1.

**Foundation • 16 groups**  
1 day/week/month · 2 item CRUD and moves · 3 recurrence and exceptions · 4 all-day · 5 categories/colors · 6 Work/Free Blocks · 7 Today · 8 persistent login · 9 persistence/isolation · 10 responsive installed PWA · 11 reminders/checklists · 12 manual travel · 13 sleep · 14 weekly periods · 15 Apple subscription · 16 first-run onboarding.

**Overall MVP • 18 groups**  
1 calendar/recurrence · 2 assignments · 3 flexible activities · 4 rolling scheduler · 5 Java worker · 6 repair · 7 availability/sleep/workload · 8 accounts/privacy/PWA · 9 projects/milestones · 10 strategy comparison · 11 Wind-Down · 12 Focus/music · 13 Pomodoro · 14 morning checks · 15 interactive onboarding with isolated examples · 16 workload dashboard · 17 external roadmap import · 18 private ICS.

## 2. Pre-design checklist • v0.1

- [x] Individual audience, daily-use goal, exclusions and release scope
- [x] Navigation, calendar interactions, defaults and ownership
- [x] Data design and interface baseline
- [ ] Verify runtime dependencies, actual hosting compatibility and device behavior before relying on them

## 3. Design checklist • v0.1

Requirements, functional design, architecture and logical database/API design complete. Implementation planning starts with authentication → preferences → isolated item CRUD → range views → recurrence → extensions → settings → feed → onboarding/PWA. Implementation, integration tests, performance checks, deployment and daily-use review remain open. Distributed scheduling begins in v0.3.

## 4. Overall MVP checklist

MVP-01 scope, 02 authentication, 03 calendar, 04 tasks/projects, 05 availability and 06 scheduling were confirmed previously. MVP-07 through 17 were reopened for this delegated review and are covered individually above. All 17 now have a requirements baseline. Six were previously confirmed and eleven use delegated defaults. Detailed future engineering and acceptance tests remain open.

## 5. Calendar Foundation checklist

| Stage | Status |
|---|---|
| CF-01 scope, CF-02 requirements, CF-03 functional design | Complete |
| CF-04 visual design | Deferred |
| CF-05 architecture, CF-06 database | Complete |
| CF-07 API | Delegated design baseline in companion document |
| Seven remaining slots | Proposed sequence below, historical labels unavailable |

Six of fourteen stages covered at design level including CF-07. Proposed remaining stages are environment, identity and persistence, calendar interactions, recurrence and extensions, settings and integrations, QA and device validation, deployment and daily-use review. No implementation progress claimed.

## Reference checks

- [Render Free](https://render.com/docs/free) · 750 shared hours/month, idle spin-down after 15 minutes. Two busy services can exhaust the allowance.
- [Neon](https://neon.com/pricing) and [Vercel Hobby](https://vercel.com/docs/plans/hobby) · verify current quotas again before deployment. Keep domain renewal separate.
- [Cron triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/) · evaluate trigger timing in deployment tests.
- [Apple subscriptions](https://support.apple.com/en-ca/guide/iphone/iph3d1110d4/ios), [ActivityKit](https://developer.apple.com/documentation/activitykit), [Home Screen push](https://webkit.org/blog/13966/).
