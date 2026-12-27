# Calendar Foundation · CF-06 and CF-07
Logical design baseline · 17 December 2026 · No endpoints or migrations implemented

> **Amended 23 December 2026 by [ADR 0002](adr/0002-local-time-is-the-record.md).** Requests send local time and zone, not offset timestamps, and the creation example below uses an outdated Vancouver offset. [`contracts/openapi.yaml`](../contracts/openapi.yaml) replaces this contract one feature at a time, starting with accounts. Where they differ, that file is right.

## Database validation

The accepted 18 logical tables cover identity (users, allowed_accounts, spring_session, spring_session_attributes), settings (user_preferences, onboarding_progress), calendar (calendar_items, categories, recurrence_rules, recurrence_exceptions), extensions (travel_reservations, reminders, checklist_items), availability (weekly_working_periods, availability_overrides, sleep_preferences, sleep_overrides) and integration (calendar_subscriptions).

Physical refinements below address gaps in the logical model.

- Use owner plus UUID foreign keys including category, series and replacement links. Never take ownership from client input. Index owner plus time/date and unique owner, series and original occurrence key. Permit manual overlaps. On category deletion clear references and advance affected versions transactionally.
- Each recurring checklist definition needs separate completion rows keyed by owner, definition and occurrence. Store sparse occurrence overrides for notifications and travel, including explicit suppression. Never copy completion to a new occurrence.
- Keep original occurrence keys as immutable local date/time plus source zone and fold, or date for all-day. Expose opaque keys. For a moved instance keep the original key. Query both original slots and moved replacements and deduplicate. Exclude replacement rows from standalone results.
- Expand in the original IANA zone. Skip missing monthly dates. Shift DST gaps forward by the transition duration and use the earlier ambiguous instant unless explicitly disambiguated. Preserve elapsed duration. For manually entered nonexistent times return a suggested valid time for confirmation. Device travel changes display only.
- Split at the original slot. Truncate the old rule, preserve history, subtract consumed slots from COUNT and transfer applicable later exceptions, reminders and completion records atomically. Retain stable aliases for transferred keys. If a rule change would orphan any exception or history, return a conflict with affected keys and require explicit resolution. Never silently drop records.
- Keep a short-lived owner-scoped undo record for reversible edits and deletes. Restore within 30 seconds only if all affected revisions still match. Purge expired records. No undo for account deletion or credential revocation.
- Before coding, verify Spring Session DDL against the selected dependency. Use Flyway for physical changes. No future scheduling tables.

## HTTP contract

HTTPS JSON under /api/v1 except the ICS route. UUID identifiers, ISO dates, offset timestamps, IANA zones and exclusive ends. GET returns 200. POST creates return 201 with Location and the resource. Updates return 200 with the new resource. Deletion returns 204 or 200 with an undo token and expiry. Collections return an items array.

Authenticated by default. Use a host-only Secure, HttpOnly, SameSite=Lax session cookie on the API host with exact allowed frontend origin, credentials and CSRF header on all mutations including login. Fetch a fresh CSRF token after authentication. Proposed 30-day idle and 90-day absolute lifetime. Recheck disabled accounts, rotate sessions on login, rate-limit authentication and redact credentials.

Return strong ETags on resources. Require If-Match for existing resource changes, including occurrence edits against the parent series. Range results include the parent ETag for each item. Increment parent versions on nested changes. Missing precondition 428, stale 412. Refetch and offer to reapply. Never blindly overwrite. Deduplicate retried creates using an account-scoped Idempotency-Key and request hash.

| Method and path | Request → response |
|---|---|
| GET /auth/csrf | Public → token and header name |
| POST /auth/register | Public email, invitation token, password, display name and zone → account plus initial categories, settings and onboarding, atomically |
| POST /auth/login | Public email and password → session and account summary |
| POST /auth/logout or /auth/logout-all | Revoke current or all sessions → 204 |
| GET /me, DELETE /me | Read profile or delete after recent reauthentication and explicit confirmation. Purge owned rows, undo records, sessions and feed credentials |
| GET, PATCH /preferences | Account timezone and default preferences → saved settings |
| GET /occurrences?from=2027-01-04&to=2027-01-11&zone=America%2FVancouver | Up to 62 local dates → effective occurrences, including travel intersecting the window. Today uses one day. Cap at 5,000 results and reject oversized queries explicitly |
| POST /items, GET /items/{id} | Item body → saved definition with id, defaults, child IDs and version |
| PATCH, DELETE /items/{id}?scope=ONE&key=… | Partial fields or deletion. ONE and FUTURE require original key. SERIES targets entire rule. Omit scope for nonrecurring items. Return changed IDs, new versions and any undo information |
| PUT /items/{id}/checks/{checkId}?key=… | completed boolean → occurrence completion and new parent version. Omit key only for nonrecurring items |
| POST /undo | Single-use undo token → restored IDs and versions, 409 if expired or unsafe |
| GET, POST /categories and PATCH, DELETE /categories/{id} | Name, #RRGGBB color, workload default → account category |
| GET, PUT /working-week | Seven ISO weekdays with arrays of local intervals. Empty disables a day. Copy by submitting the resulting week |
| GET /availability-extensions?from=…&to=… and PUT, DELETE /availability-extensions/{date} | Extra local intervals for a date → saved intervals or reset |
| GET, PUT /sleep and GET, PUT, DELETE /sleep/nights/{date} | Bedtime and wake time → regular or effective nightly times. Deleting an override restores the default |
| GET, PATCH /onboarding | Last step and completion status → saved progress |
| GET, POST /subscriptions and DELETE /subscriptions/{id} | List metadata, create with one-time URL or revoke |
| POST /subscriptions/{id}/rotate | Atomically revoke old credential and return new URL once |

New date-specific resources use If-None-Match: * on first write. Weekly and sleep intervals use the configured zone and the start date. An earlier end rolls into the next day. Reject equal endpoints. Merge overlapping eligibility for display and keep sleep independent.

## Example creation body

```json
{
  "type": "EVENT",
  "title": "Java lecture",
  "timezone": "America/Vancouver",
  "allDay": false,
  "startAt": "2027-01-04T09:00:00-08:00",
  "endAt": "2027-01-04T11:00:00-08:00",
  "recurrence": {"frequency":"WEEKLY","interval":1,"weekdays":[1],"count":4},
  "travel": {"beforeMinutes":20,"afterMinutes":10},
  "notifications": [{"minutesBefore":30,"enabled":true}],
  "checklist": [{"text":"Bring laptop"}]
}
```

Optional fields include description, location, categoryId, blocksAvailability and countsTowardWorkload. PATCH omission preserves fields. Explicit null clears optional values. Supplied child arrays replace their collection using stable IDs. Reject loss of completed history. ONE creates a replacement or cancellation. FUTURE returns both segment IDs. SERIES preserves historical snapshots where needed.

EVENT defaults to blocking when timed and informational when all-day. WORK_BLOCK always blocks and defaults to productive. FREE_BLOCK always blocks and never counts. REMINDER never blocks or counts and can be a point. Require a nonblank title up to 255 characters. Timed intervals require end after start except point reminders. All-day uses startDate and exclusive endDate only. Travel requires a timed event. Attached notifications are distinct from standalone reminders. No background delivery guarantee.

Rules use DAILY, WEEKLY or MONTHLY with positive interval and optional inclusive untilDate or positive count, never both. ISO weekdays are 1–7. Monthly day is 1–31. Seek directly to the requested interval with bounded expansion. Include overlapping intervals and points at or after the start and before the end.

Occurrence results include itemId, occurrenceKey, etag, effective item fields, travel intervals, notification settings and checklist state. For the example, cancelling Jan 11 and moving Jan 18 to Jan 19 must yield Jan 4, 19 and 25 exactly once. A Jan 19-only query still returns the move. Marking Jan 4 prepared must leave Jan 19 unchecked.

## Feed and errors

GET /calendar/{secret}.ics uses the bearer URL alone. Generate 32 random bytes, store only a digest, redact logs and disable shared caching. Use stable UIDs for expanded occurrences in a rolling 90-day past and 365-day future window. Publish confirmed titles, times and optional location only. Preserve all-day dates and mark nonblocking items transparent. Exclude private notes, checklist data, credentials and drafts. Test client refresh, moved events and removals on iPhone.

Return application/problem+json with status, code, title, fieldErrors and requestId. Use 400 malformed input, 401 missing session, 403 forbidden or CSRF, 404 absent or foreign resource, 409 unresolved edit conflict, 422 invalid fields, 429 throttled. Never expose another user's data in an error.

Before release test actual browser cookies, cross-account child IDs, feed revocation, DST transitions, month ends, moved occurrences across range boundaries, stale writes, split rollback and account deletion.
