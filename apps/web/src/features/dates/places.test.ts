// @vitest-environment node
import { describe, expect, test } from "vitest";
import { monthDays, monthStart } from "./dates";
import {
  periodOf,
  placeOn,
  placeQuery,
  placeTitle,
  readPlace,
  shiftPlace,
} from "./places";

const read = (query: string) => {
  const place = readPlace(new URLSearchParams(query));
  return place && placeQuery(place);
};

describe("what an address asks for", () => {
  test.each([
    ["day=2027-01-06", "day=2027-01-06"],
    ["week=2027-01-06", "week=2027-01-04"],
    ["month=2027-01", "month=2027-01"],
    // Other words are no concern of it.
    ["from=calendar&day=2027-01-06", "day=2027-01-06"],
  ])("%j is %s", (query, place) => {
    expect(read(query)).toBe(place);
  });

  test.each([
    "",
    "day=",
    "day=2027-02-29",
    "day=today",
    "week=2027-1-4",
    "month=2027-00",
    "month=2027-13",
    "month=2027-1",
    "month=2027-01-01",
    "month=9999-12",
    "day=2027-01-06&week=2027-01-04",
    "week=2027-01-04&week=2027-01-11",
  ])("%j names nothing", (query) => {
    expect(read(query)).toBeNull();
  });
});

describe("the days of a month's weeks", () => {
  test.each([
    ["2027-02-01", 28, "2027-02-01", "2027-02-28"],
    ["2027-01-01", 35, "2026-12-28", "2027-01-31"],
    ["2027-08-01", 42, "2027-07-26", "2027-09-05"],
    // A leap year.
    ["2028-02-01", 35, "2028-01-31", "2028-03-05"],
  ])("of %s are %i, from %s to %s", (month, count, first, last) => {
    const days = monthDays(month);

    expect(days).toHaveLength(count);
    expect([days[0], days.at(-1)]).toEqual([first, last]);
  });

  test("move by months across years", () => {
    expect(monthStart("2027-01-31", -1)).toBe("2026-12-01");
    expect(monthStart("2027-12-01", 1)).toBe("2028-01-01");
  });
});

test("a day, week and month know their days, names and neighbours", () => {
  const about = (view: "day" | "week" | "month") => {
    const place = placeOn(view, "2027-03-31");
    return [
      periodOf(place),
      placeTitle(place),
      placeQuery(shiftPlace(place, -1)),
      placeQuery(shiftPlace(place, 1)),
    ];
  };

  expect(about("day")).toEqual([
    ["2027-03-31", "2027-03-31"],
    "Wednesday 31 March 2027",
    "day=2027-03-30",
    "day=2027-04-01",
  ]);
  expect(about("week")).toEqual([
    ["2027-03-29", "2027-04-04"],
    "29 March to 4 April 2027",
    "week=2027-03-22",
    "week=2027-04-05",
  ]);
  expect(about("month")).toEqual([
    ["2027-03-01", "2027-03-31"],
    "March 2027",
    "month=2027-02",
    "month=2027-04",
  ]);
});
