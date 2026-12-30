// @vitest-environment node
import { describe, expect, test } from "vitest";
import { changed, moveBy, resizeBy } from "./drag";

const at = (time: string, date = "2027-01-04") => `${date}T${time}:00-07:00`;
const HOUR = 60;
const DAY = 24 * HOUR;

describe("a move", () => {
  test.each([
    // Started at, days across, minutes down, and how far it goes.
    ["09:00", 0, 60, 60],
    ["09:00", 0, -60, -60],
    ["09:00", 3, 0, 3 * DAY],
    // To the grid's steps, not steps from where it began.
    ["09:10", 0, 10, 5],
    ["09:10", 0, 18, 20],
    ["09:10", 0, -8, -10],
    // Less than half a step leaves the time, even off the grid.
    ["09:10", 0, 7, 0],
    ["09:10", 1, -7, DAY],
    // Taken by its first part, it stays on the day it is carried to.
    ["09:00", 0, -10 * HOUR, -9 * HOUR],
    ["23:00", 0, 3 * HOUR, 45],
    ["23:50", 1, 0, DAY],
  ])("of one at %s, %i days and %i minutes", (start, days, minutes, by) => {
    expect(moveBy(at(start), "2027-01-04", days, minutes)).toBe(by);
  });

  test("of one taken by its second day goes where the pointer does", () => {
    // It starts at 23:00 the evening before the part that was taken.
    const start = at("23:00", "2027-01-03");

    expect(moveBy(start, "2027-01-04", 0, -30)).toBe(-30);
    expect(moveBy(start, "2027-01-04", 0, 90)).toBe(90);
    expect(moveBy(start, "2027-01-04", 1, 0)).toBe(DAY);
  });
});

describe("another end", () => {
  const start = at("09:00");
  const end = at("11:00");

  test.each([
    [0, 30, 30],
    [0, -7, 0],
    // Never shorter than a step.
    [0, -4 * HOUR, -105],
    // No further than the foot of the day.
    [0, 20 * HOUR, 13 * HOUR],
    [1, 0, DAY],
    [-1, 0, -105],
  ])("%i days across and %i minutes down is %i", (days, minutes, by) => {
    expect(resizeBy(start, end, "2027-01-04", days, minutes)).toBe(by);
  });

  test("is on the grid's step, and at least a step after an odd start", () => {
    expect(resizeBy(at("09:10"), at("10:10"), "2027-01-04", 0, 30)).toBe(35);
    expect(resizeBy(at("09:10"), at("09:20"), "2027-01-04", 0, -30)).toBe(5);
  });

  test("counts an end at midnight as the foot of the day before", () => {
    const midnight = at("00:00", "2027-01-05");

    expect(resizeBy(at("22:00"), midnight, "2027-01-04", 0, -30)).toBe(-30);
  });
});

test("the same minutes go on to both clocks, and nothing is converted", () => {
  const times = {
    startAt: "2027-01-04T11:00:00-05:00",
    endAt: "2027-01-04T13:00:00-05:00",
    startLocal: "2027-01-04T09:00",
    endLocal: "2027-01-04T11:00",
  };

  expect(changed(times, "move", 14 * HOUR)).toEqual({
    startAt: "2027-01-05T01:00:00-05:00",
    endAt: "2027-01-05T03:00:00-05:00",
    startLocal: "2027-01-04T23:00",
    endLocal: "2027-01-05T01:00",
  });
  expect(changed(times, "resize", 15)).toEqual({
    ...times,
    endAt: "2027-01-04T13:15:00-05:00",
    endLocal: "2027-01-04T11:15",
  });
  expect(
    changed({ ...times, endAt: null, endLocal: null }, "move", 15),
  ).toMatchObject({ startLocal: "2027-01-04T09:15", endLocal: null });
});
