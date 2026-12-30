# ADR 0002: Local time is the record

**Status:** the behaviour is **accepted by James**, 23 December 2026. The mechanisms below it are **adopted by the technical lead** and remain open to challenge · Ticket ARCH-02 · Drafted by Opus 5.6

Astra 6.3 has not reviewed this.

## Accepted behaviour

When a region changes its clock rules, a saved 09:00 lecture stays at 09:00 in its own zone.

This amends the confirmed decision to retain "source IANA zone and instant". The local time and zone are now the record, and the instant is derived from them.

**Why it matters.** British Columbia moved to permanent UTC−07:00 in 2026. Take a lecture saved earlier for 4 January 2027 at 09:00 in Vancouver:

| What we treat as the record | What the student sees |
|---|---|
| The instant, `17:00Z` | 10:00 |
| The local time and zone | 09:00 |

Appendix B already expands recurring items from local time. Without this decision, a weekly lecture would stay at 09:00 while a single one moved.

**Unchanged.** All-day items are still plain dates. Travelling still changes only how a time is displayed.

## Mechanisms

### 1. Store the start as local time, and the length as a duration

| Stored | Example |
|---|---|
| Local start | `2027-01-04T09:00` |
| Zone | `America/Vancouver` |
| Offset, used only to choose between repeated hours | `-07:00` |
| Duration | 2 hours |

Users still enter an end time. The server converts it to a duration when saving.

Storing a local end instead can produce an invalid event. In Toronto, 01:30 to 01:30 on 7 November 2027 can last one hour because the clocks go back. If Toronto abolished clock changes, that event would have zero length. A stored duration remains valid. It also matches Appendix B, which preserves elapsed duration for recurring items.

### 2. Derive instants when reading

| | Derive on read (adopted) | Store the instant too |
|---|---|---|
| After a rule change | Correct as soon as the server has the new rules | Wrong until a repair job has rewritten every affected row |
| Range query | Fetch two days extra on each side, then filter exactly in Java | Exact in SQL |
| Extra parts | None | A repair job and a record of which rules were used |

Two days are needed because two zones can be 26 hours apart, UTC+14 and UTC−12. (Corrected 29 December 2026. This said one day, which missed an event at 01:00 in Kiritimati that still belonged to the week at UTC−12.) The start is compared with the end of the range, and the start plus the duration with its beginning, so that long events are found. A window is at most 62 days for one person, so the extra rows are few. ARCH-05 confirms the columns and index.

### 3. Send local times in requests

CF-07 has the client send `"startAt": "2027-01-04T09:00:00-08:00"`. That makes the client calculate an offset, and a phone with old rules would calculate the wrong one and have its save rejected. Send what the user typed instead:

```json
{ "startLocal": "2027-01-04T09:00", "endLocal": "2027-01-04T11:00", "timezone": "America/Vancouver" }
```

An offset is optional and needed only to choose the second of two repeated hours. Responses still return `startAt` and `endAt` with offsets. When the device is in the item's own zone, the client shows the clock reading it was sent and does not convert it.

CF-07 is a delegated default, so the leads can change this. ARCH-06 finalizes the field names.

## Method contracts

```java
record SourceTime(LocalDateTime local, ZoneId zone, ZoneOffset offset) {
    static SourceTime of(LocalDateTime local, ZoneId zone)
    static SourceTime of(LocalDateTime local, ZoneId zone, ZoneOffset chosen)
    Instant instant()
}
```

**`of` is strict** because a person is present to correct a mistake.

| Local time | Without an offset | With an offset |
|---|---|---|
| Ordinary | Accept | Accept if it matches, otherwise `OFFSET_ZONE_MISMATCH` |
| Occurs twice | Use the earlier | Use the chosen one |
| Never occurs | `TIME_DOES_NOT_EXIST` with a suggested time | Same |

**`instant()` never fails** because it runs while showing a calendar, when nobody can answer a question. If a rule change means the stored time no longer exists, it moves forward by the length of the gap. The JDK's `ZonedDateTime.ofLocal(local, zone, offset)` already does exactly this, and it matches Appendix B's rule for recurring items, so both use it.

`SourceTime` replaces the `resolve` method first proposed in ARCH-01.

## Consequences

- The server needs current zone rules more than ever. With old rules, every derived instant for an affected zone is wrong until it is upgraded. The data itself stays correct, so upgrading is the whole repair.
- An upgrade can change a returned `startAt` without changing the item's version. This is acceptable: the version protects edits, and the user's data has not changed.
- The feed ticket must decide whether ICS sends local time with a zone or UTC.

## Tests this adds

1. A single and a weekly 09:00 lecture both stay at 09:00 when their zone's rules change. The test supplies its own rules, so it does not depend on the JDK.
2. A repeated hour uses the earlier time by default and the later one when chosen.
3. A skipped hour is rejected when typed, but shown moved forward when already stored.
4. An event across a clock change keeps its duration.
5. An item near a window's edge appears for zones at both extremes of offset.
6. CI fails if the JDK does not place Vancouver at `-07:00` on 4 January 2027.

The methods were tried in a scratch file, simulating a rule change by switching zones. Cases 2 and 3 behaved as described, as did the single lecture in case 1. The rest have not been run.
