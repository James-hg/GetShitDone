# Backlog · v0.1 Calendar Foundation

Updated 30 December 2026 · [How we work](DELIVERY.md)

Ticket ids ending in `A` belong to the API developer and `W` to the Web developer. Only tickets listed under Now have a full specification. The rest are outlines, written up once their design is finished, so that they rest on decisions and not guesses.

## Now

**Wave 4, second half.** The API developer builds [CAL-09A](tickets/CAL-09A.md), then [CAL-08A](tickets/CAL-08A.md). The Web developer builds [CAL-09W](tickets/CAL-09W.md), [CAL-07W](tickets/CAL-07W.md), then [CAL-10W](tickets/CAL-10W.md).

The first half is complete ([CAL-03A](tickets/CAL-03A.md), [CAL-03W](tickets/CAL-03W.md)). On 30 December 2026, with the real web app, API and PostgreSQL in Chromium and WebKit, an event was moved and put back with Undo. A second tab with an old copy was refused, and showed both versions. A deletion and a change whose answers were lost succeeded when sent again. A deleted category came back with its events. Another account could neither open the event nor use its Undo.

Wave 0 is complete ([ENV-01A](tickets/ENV-01A.md), [ENV-01W](tickets/ENV-01W.md)). On 27 December 2026 both apps ran together from a fresh clone.

Wave 1 is complete ([ID-01A](tickets/ID-01A.md), [ID-01W](tickets/ID-01W.md), [ID-03A](tickets/ID-03A.md), [ID-03W](tickets/ID-03W.md)). On 29 December 2026, with the real web app, API and PostgreSQL in Chromium and WebKit, a person registered from an invitation, stayed logged in through an API restart, and logged out. The invitation could not be used again.

Wave 2 is built ([PREF-01A](tickets/PREF-01A.md), [PREF-01W](tickets/PREF-01W.md)). On 29 December 2026, with the real web app, API and PostgreSQL in Chromium and WebKit, two accounts could not see, change or delete each other's categories, and settings survived an API restart. The other half of its check, login on the real domains, waits for OPS-01.

Wave 3 is complete ([CAL-01A](tickets/CAL-01A.md), [CAL-01W](tickets/CAL-01W.md), [CAL-02A](tickets/CAL-02A.md), [CAL-02W](tickets/CAL-02W.md)). On 29 December 2026, with the real web app, API and PostgreSQL in Chromium and WebKit, "Java lecture" was saved again after its first answer was lost, and appeared once in Today and once in Week. A device in Toronto showed it at 11:00 with 09:00 beside it. Another account saw nothing.

**Known limits:** The Add event page needs HTTPS or `localhost`. After adding an event in another time zone near midnight on Sunday, Calendar can open on the week beside it. If the server refused a device's time zone, that person could not register, because the form shows the zone but cannot change it. After a failed session check, "Try again" loses keyboard focus.

**Next for the leads:** the wave 5 design, for James to accept once wave 4 is complete. OPS-01 waits for James to create the hosting accounts.

## Waves

Within a wave the two columns run in parallel. Tickets in one column run in order.

| Wave | API developer | Web developer | Design needed first |
|---|---|---|---|
| 0 Skeletons | ENV-01A | ENV-01W | ARCH-01, ARCH-03 (done) |
| 1 Accounts | ID-01A, ID-03A | ID-01W, ID-03W | [Wave 1 design](design/wave-1-accounts.md) (done) |
| 2 Settings | PREF-01A | PREF-01W | [Wave 2 design](design/wave-2-settings.md) (done) |
| 3 First event | CAL-01A, CAL-02A | CAL-01W, CAL-02W | [Wave 3 design](design/wave-3-first-event.md) (done) |
| 4 Everyday editing | CAL-03A, CAL-09A, CAL-08A | CAL-03W, CAL-09W, CAL-07W, CAL-10W | [Wave 4 design](design/wave-4-everyday-editing.md) (done) |
| 5 Recurrence | CAL-04A, CAL-05A | CAL-04W, CAL-05W | Series splitting design |
| 6 Around events | CAL-06A, PREF-02A | CAL-06W, PREF-02W | Occurrence state design |
| 7 Feed and first run | FEED-01A, ONB-01A, ID-02A | FEED-01W, ONB-01W, ID-02W | Feed threat review |
| 8 Release | Fixes | PWA-01W, fixes | Release checklist |

The leads run OPS-01 during wave 2, and OPS-02, QA-01 and REL-01 during wave 8. An *independent* ticket can start as soon as its own dependency and design are done, whatever the wave.

ARCH-09, ARCH-10, ARCH-11 and ARCH-13 are settled a part at a time inside the tickets that need them.

### What proves each wave

| Wave | Check with both apps running |
|---|---|
| 0 | Both start from a fresh clone. Both CI jobs are green |
| 1 | Register with an invitation, log in, restart the API, still logged in. The invitation cannot be reused |
| 2 | Two accounts cannot see each other's categories. Login works on the real domains |
| 3 | "Java lecture" appears once in Today and once in Week. Retrying the save does not duplicate it |
| 4 | Move an event, undo it, then see a stale edit from a second tab refused |
| 5 | Four weekly lectures, 11 January cancelled, 18 January moved to the 19th: shows 4, 19 and 25 January, once each |
| 6 | "Bring laptop" ticked on 4 January stays unticked on 19 January |
| 7 | The Apple subscription shows a moved event, then stops after it is revoked |
| 8 | Installed and used on a real iPhone. A backup is restored successfully |

## Tickets

| Ticket | Delivers | Depends on |
|---|---|---|
| ENV-01A | Backend that starts, migrates an empty database and enforces boundaries in CI | None |
| ENV-01W | Frontend that builds, with lint, tests and CI | None |
| ID-01A | Invitations, registration, CSRF, error format, boundary rules 8 to 10 | ENV-01A |
| ID-03A | Login, logout, sessions, `GET /me` | ID-01A |
| ID-01W | Typed client, forwarding to the API, register screen | ENV-01W |
| ID-03W | Login, logout, signed-out handling, app navigation | ID-01W |
| PREF-01A | Account zone (added to registration), default settings, categories | ID-03A |
| PREF-01W | Settings page for zone and categories, zone when registering | ID-03W |
| OPS-01 | First deployment to the real domains. Also checks how long forwarding waits for a sleeping API, and whether production should ignore the plain `csrf` cookie. Leads and James | ID-03A, ID-03W |
| CAL-01A | Create and read one timed event | PREF-01A |
| CAL-02A | Occurrences in a date range | CAL-01A |
| CAL-01W | Create-event form | PREF-01W |
| CAL-02W | Today and Week views | CAL-01W |
| CAL-03A | Edit, move, delete, undo, description, location | CAL-02A |
| CAL-03W | The same in the interface | CAL-02W |
| CAL-09A | All-day items, Work Blocks, Free Blocks, reminders | CAL-03A |
| CAL-09W | The same in the interface | CAL-03W |
| CAL-08A | Recurrence engine, a pure Java calculation. *Independent* | ENV-01A |
| CAL-04A | Create recurring items and show them in date ranges | CAL-02A, CAL-08A |
| CAL-07W | Day and Month views | CAL-09W |
| CAL-10W | Dragging and resizing with a mouse. Can move later without blocking anything | CAL-07W |
| CAL-05A | This one, this and future, whole series. Splitting and exceptions | CAL-03A, CAL-04A |
| CAL-04W | Recurrence editor | CAL-03W |
| CAL-05W | Scope choices and conflict messages | CAL-04W |
| CAL-06A | Travel, notifications, checklists | CAL-05A |
| CAL-06W | The same in the interface | CAL-05W |
| PREF-02A | Working week, extra hours, sleep | PREF-01A |
| PREF-02W | The same in the interface | PREF-01W |
| FEED-01A | Private Apple Calendar feed. Failure logs include the path, so the feed's secret address must be kept out of them | CAL-05A |
| FEED-01W | Create, rotate and revoke the subscription | PREF-01W |
| ONB-01A | First-run progress | PREF-02A |
| ONB-01W | First-run setup screens | PREF-02W |
| ID-02A | Account deletion, log out everywhere, password reset link, disabling an account | FEED-01A |
| ID-02W | The same in the interface | ID-03W |
| PWA-01W | Installable app, including iPhone. *Independent* | OPS-01 |
| OPS-02 | Backup, restore and rollback rehearsal. Leads | OPS-01 |
| QA-01 | iPhone and accessibility testing. Leads and James | All of the above |
| REL-01 | v0.1 release | QA-01, OPS-02 |

**OPS-01 comes early on purpose.** Whether login cookies survive forwarding between two hosts and the free hosting limits are the assumptions most likely to be wrong. James will need to create the hosting accounts and change DNS, since leads cannot do either.

## Coverage of the 16 Foundation groups

| Group | Tickets |
|---|---|
| 1 Day, week, month | CAL-02W, CAL-07W |
| 2 Item editing and moves | CAL-01A, CAL-01W, CAL-03A, CAL-03W, CAL-10W |
| 3 Recurrence and exceptions | CAL-08A, CAL-04A, CAL-04W, CAL-05A, CAL-05W |
| 4 All-day | CAL-09A, CAL-09W |
| 5 Categories and colors | PREF-01A, PREF-01W |
| 6 Work and Free Blocks | CAL-09A, CAL-09W |
| 7 Today | CAL-02A, CAL-02W |
| 8 Persistent login | ID-03A, ID-03W |
| 9 Persistence and isolation | ID-03A, PREF-01A, OPS-02 |
| 10 Installed PWA | PWA-01W, QA-01 |
| 11 Reminders and checklists | CAL-06A, CAL-06W |
| 12 Manual travel | CAL-06A, CAL-06W |
| 13 Sleep | PREF-02A, PREF-02W |
| 14 Weekly periods | PREF-02A, PREF-02W |
| 15 Apple subscription | FEED-01A, FEED-01W |
| 16 First-run onboarding | ONB-01A, ONB-01W |
