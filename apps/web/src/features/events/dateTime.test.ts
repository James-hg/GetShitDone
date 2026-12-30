// @vitest-environment node
import { afterEach, describe, expect, test, vi } from "vitest";
import {
  addMinutes,
  isDate,
  minutesBetween,
  mondayOf,
  startingTimes,
} from "./dateTime";

afterEach(() => vi.unstubAllEnvs());

const at = (date: string, time: string) => ({ date, time });

// The Date constructor with numbers reads them on the device's clock.
describe("how the form starts", () => {
  test("is the next full hour, for one hour", () => {
    expect(startingTimes(new Date(2027, 0, 4, 8, 15), null)).toEqual({
      start: at("2027-01-04", "09:00"),
      end: at("2027-01-04", "10:00"),
    });
  });

  test("goes to the hour after one that is exactly full", () => {
    expect(startingTimes(new Date(2027, 0, 4, 9, 0), null).start).toEqual(
      at("2027-01-04", "10:00"),
    );
  });

  test("ends on the next day near midnight", () => {
    expect(startingTimes(new Date(2027, 11, 31, 22, 30), null)).toEqual({
      start: at("2027-12-31", "23:00"),
      end: at("2028-01-01", "00:00"),
    });
  });

  test("starts tomorrow when today has no full hour left", () => {
    expect(startingTimes(new Date(2027, 0, 4, 23, 30), null)).toEqual({
      start: at("2027-01-05", "00:00"),
      end: at("2027-01-05", "01:00"),
    });
  });

  test.each([
    [8, "09:00", "10:00"],
    [22, "23:00", "00:00"],
    // No full hour is left today, and the date asked for is still the one.
    [23, "00:00", "01:00"],
  ])("keeps a date that was asked for, at %i:30", (hour, from, to) => {
    const now = new Date(2027, 0, 4, hour, 30);

    expect(startingTimes(now, "2027-03-20")).toEqual({
      start: at("2027-03-20", from),
      end: at(to === "00:00" ? "2027-03-21" : "2027-03-20", to),
    });
  });

  test.each(["", "2027-02-30", "2027-13-01", "2027-1-4", "tomorrow"])(
    "uses today instead of %j",
    (asked) => {
      expect(startingTimes(new Date(2027, 0, 4, 8), asked).start.date).toBe(
        "2027-01-04",
      );
    },
  );
});

test("knows a real date", () => {
  expect(isDate("2028-02-29")).toBe(true);
  expect(isDate("2027-02-29")).toBe(false);
  // Not read as 1927.
  expect(isDate("0027-01-04")).toBe(true);
});

// In Toronto the clocks go from 02:00 to 03:00 on 14 March 2027.
test("counts clock readings, whatever the device's zone does", () => {
  vi.stubEnv("TZ", "America/Toronto");
  // Guards the test itself: this zone must be the one in use.
  expect(new Date(2027, 2, 14, 2, 30).getHours()).toBe(3);

  expect(addMinutes(at("2027-03-14", "01:30"), 60)).toEqual(
    at("2027-03-14", "02:30"),
  );
  expect(
    minutesBetween(at("2027-03-13", "09:00"), at("2027-03-14", "09:00")),
  ).toBe(24 * 60);
});

test.each([at("", "09:00"), at("2027-01-04", ""), at("20270-01-04", "09:00")])(
  "has no length to or from the unfinished %j",
  (unfinished) => {
    expect(minutesBetween(unfinished, at("2027-01-04", "10:00"))).toBeNull();
    expect(addMinutes(unfinished, 60)).toBeNull();
  },
);

test.each([
  ["2027-01-04", "2027-01-04"],
  ["2027-01-10", "2027-01-04"],
  ["2027-01-11", "2027-01-11"],
  ["2027-01-01", "2026-12-28"],
])("names the week of %s by its Monday, %s", (date, monday) => {
  expect(mondayOf(date)).toBe(monday);
});

test("names no week for what is not a date", () => {
  expect(mondayOf("")).toBeNull();
});
