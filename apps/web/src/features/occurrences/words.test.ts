// @vitest-environment node
import { describe, expect, test } from "vitest";
import type { Occurrence } from "./occurrences";
import { allDayFirst, isOn, timesOf } from "./words";

// As the server writes it for a device in the same zone as the event, unless
// "local" says what the event's own clock read.
function occurrence(
  start: string,
  end: string,
  local?: { start: string; end: string; zone: string },
): Extract<Occurrence, { allDay: false }> {
  return {
    itemId: "1",
    occurrenceKey: "once",
    type: "EVENT",
    title: "Java lecture",
    categoryId: null,
    allDay: false,
    startDate: null,
    endDate: null,
    startAt: `${start}:00-05:00`,
    endAt: `${end}:00-05:00`,
    startLocal: local?.start ?? start,
    endLocal: local?.end ?? end,
    timezone: local?.zone ?? "America/Toronto",
    location: null,
    version: 0,
  };
}

describe("the days an event is on", () => {
  const days = ["03", "04", "05", "06", "07"].map((day) => `2027-01-${day}`);
  const on = (start: string, end: string) =>
    days.filter((date) => isOn(occurrence(start, end), date));

  test.each([
    ["2027-01-04T09:00", "2027-01-04T11:00", ["04"]],
    // Past midnight: both days.
    ["2027-01-04T23:00", "2027-01-05T01:00", ["04", "05"]],
    // Ending at midnight does not reach the next day.
    ["2027-01-04T22:00", "2027-01-05T00:00", ["04"]],
    ["2027-01-04T13:00", "2027-01-06T15:00", ["04", "05", "06"]],
    ["2027-01-04T00:00", "2027-01-06T00:00", ["04", "05"]],
    // A repeated hour can put the end earlier on the clock than the start.
    ["2027-01-04T01:30", "2027-01-04T01:00", ["04"]],
    ["2027-01-04T00:00", "2027-01-04T00:00", ["04"]],
  ])("from %s to %s are %j", (start, end, expected) => {
    expect(on(start, end)).toEqual(expected.map((day) => `2027-01-${day}`));
  });
});

describe("what it says about its times", () => {
  test.each([
    ["2027-01-04T09:00", "2027-01-04T11:00", "09:00–11:00"],
    ["2027-01-04T22:00", "2027-01-05T00:00", "22:00–00:00"],
    [
      "2027-01-04T23:00",
      "2027-01-05T01:00",
      "Mon 4 Jan 23:00 to Tue 5 Jan 01:00",
    ],
    [
      "2027-01-04T09:00",
      "2027-01-05T09:00",
      "Mon 4 Jan 09:00 to Tue 5 Jan 09:00",
    ],
  ])("from %s to %s is %j", (start, end, words) => {
    expect(timesOf(occurrence(start, end))).toBe(words);
  });

  test("adds the event's own times when its clock read differently", () => {
    const one = occurrence("2027-01-04T11:00", "2027-01-04T13:00", {
      start: "2027-01-04T09:00",
      end: "2027-01-04T11:00",
      zone: "America/Vancouver",
    });

    expect(timesOf(one)).toBe("11:00–13:00 (09:00–11:00 America/Vancouver)");
  });

  test("names the date of its own times when that differs", () => {
    const one = occurrence("2027-01-05T01:00", "2027-01-05T02:00", {
      start: "2027-01-04T22:00",
      end: "2027-01-04T23:00",
      zone: "America/Vancouver",
    });

    expect(timesOf(one)).toBe(
      "01:00–02:00 (Mon 4 Jan 22:00 to Mon 4 Jan 23:00 America/Vancouver)",
    );
  });

  // Browsers name some zones differently, such as Asia/Calcutta.
  test("goes by the clock readings, not the zone's name", () => {
    const one = occurrence("2027-01-04T09:00", "2027-01-04T11:00", {
      start: "2027-01-04T09:00",
      end: "2027-01-04T11:00",
      zone: "Asia/Calcutta",
    });

    expect(timesOf(one)).toBe("09:00–11:00");
  });
});

// Dates only: no readings, and no zone.
function wholeDays(startDate: string, endDate: string): Occurrence {
  return {
    ...occurrence("2027-01-04T09:00", "2027-01-04T11:00"),
    allDay: true,
    startDate,
    endDate,
    startAt: null,
    endAt: null,
    startLocal: null,
    endLocal: null,
    timezone: null,
  };
}

// One time, and no end.
function reminder(start: string, local?: { start: string; zone: string }) {
  return {
    ...occurrence(start, start),
    type: "REMINDER" as const,
    allDay: false as const,
    endAt: null,
    endLocal: null,
    startLocal: local?.start ?? start,
    timezone: local?.zone ?? "America/Toronto",
  };
}

describe("an all-day item", () => {
  const days = ["04", "05", "06", "07"].map((day) => `2027-01-${day}`);

  test("is on each day up to the one before its end date", () => {
    const one = wholeDays("2027-01-05", "2027-01-07");

    expect(days.filter((date) => isOn(one, date))).toEqual([
      "2027-01-05",
      "2027-01-06",
    ]);
  });

  test("names its first and last day, or neither for one day", () => {
    expect(timesOf(wholeDays("2027-01-05", "2027-01-08"))).toBe(
      "All day, Tue 5 Jan to Thu 7 Jan",
    );
    expect(timesOf(wholeDays("2027-01-05", "2027-01-06"))).toBe("All day");
  });

  test("comes before the rest, which keep their order", () => {
    const early = occurrence("2027-01-04T01:00", "2027-01-04T02:00");
    const late = occurrence("2027-01-04T09:00", "2027-01-04T11:00");
    const whole = wholeDays("2027-01-04", "2027-01-05");

    expect(allDayFirst([early, late, whole])).toEqual([whole, early, late]);
  });
});

describe("a reminder at a time", () => {
  test("is on its own day only, and says one time", () => {
    const one = reminder("2027-01-04T23:45");

    expect(isOn(one, "2027-01-04")).toBe(true);
    expect(isOn(one, "2027-01-05")).toBe(false);
    expect(timesOf(one)).toBe("23:45");
  });

  test("adds its own time, with the date when that differs", () => {
    const same = reminder("2027-01-04T11:00", {
      start: "2027-01-04T09:00",
      zone: "America/Vancouver",
    });
    const before = reminder("2027-01-05T01:00", {
      start: "2027-01-04T22:00",
      zone: "America/Vancouver",
    });

    expect(timesOf(same)).toBe("11:00 (09:00 America/Vancouver)");
    expect(timesOf(before)).toBe("01:00 (Mon 4 Jan 22:00 America/Vancouver)");
  });
});
