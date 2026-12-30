// @vitest-environment node
import { describe, expect, test } from "vitest";
import type { Values } from "./values";
import { changeDays, lastDayOf, switched, whenOf } from "./when";

const values: Values = {
  type: "EVENT",
  title: "Java",
  allDay: false,
  start: { date: "2027-01-04", time: "09:00" },
  end: { date: "2027-01-04", time: "11:00" },
  length: 120,
  timezone: "America/Vancouver",
  firstDay: "2027-01-04",
  lastDay: "2027-01-04",
  days: 0,
  categoryId: "",
  location: "",
  description: "",
};

const at = (date: string, time: string) => ({ date, time });

describe("the last day that times cover", () => {
  test.each([
    [at("2027-01-04", "09:00"), at("2027-01-04", "11:00"), "2027-01-04"],
    // Midnight only touches the day it begins.
    [at("2027-01-04", "22:00"), at("2027-01-05", "00:00"), "2027-01-04"],
    [at("2027-01-04", "22:00"), at("2027-01-05", "00:01"), "2027-01-05"],
    [at("2027-01-04", "00:00"), at("2027-01-04", "00:00"), "2027-01-04"],
    // An end that is not there, or is before the start.
    [at("2027-01-04", "09:00"), at("", ""), "2027-01-04"],
    [at("2027-01-04", "09:00"), at("2027-01-02", "09:00"), "2027-01-04"],
  ])("from %j to %j is %s", (start, end, last) => {
    expect(lastDayOf(start, end)).toBe(last);
  });
});

describe("from times to all day and back", () => {
  test.each([
    [at("2027-01-04", "09:00"), at("2027-01-04", "11:00")],
    [at("2027-01-04", "22:00"), at("2027-01-05", "00:00")],
    [at("2027-01-04", "13:00"), at("2027-01-06", "15:00")],
  ])("leaves %j to %j as they were", (start, end) => {
    const timed = { ...values, start, end };

    const back = switched(switched(timed, { allDay: true }), {
      allDay: false,
    });

    expect(whenOf(back)).toEqual(whenOf(timed));
  });

  test("moves the times to days that were changed meanwhile", () => {
    let next = switched(values, { allDay: true });
    next = changeDays(next, "first", "2027-01-11");
    next = changeDays(next, "last", "2027-01-12");

    expect(whenOf(switched(next, { allDay: false }))).toEqual({
      timezone: "America/Vancouver",
      startLocal: "2027-01-11T09:00",
      endLocal: "2027-01-12T11:00",
    });
  });

  test("ends at midnight after the last day if it ended at midnight", () => {
    const late = {
      ...values,
      start: at("2027-01-04", "22:00"),
      end: at("2027-01-05", "00:00"),
    };
    let next = switched(late, { allDay: true });
    next = changeDays(next, "last", "2027-01-06");

    expect(whenOf(switched(next, { allDay: false }))).toMatchObject({
      endLocal: "2027-01-07T00:00",
    });
  });
});

describe("what is sent", () => {
  const whole = { ...values, allDay: true, lastDay: "2027-01-06" };

  test("is the day after the last one", () => {
    expect(whenOf(whole)).toEqual({
      allDay: true,
      startDate: "2027-01-04",
      endDate: "2027-01-07",
    });
  });

  test("is one day for a reminder, whatever last day is held", () => {
    expect(whenOf({ ...whole, type: "REMINDER" })).toEqual({
      allDay: true,
      startDate: "2027-01-04",
      endDate: "2027-01-05",
    });
  });

  test("is times for a kind that cannot be all day", () => {
    expect(whenOf({ ...whole, type: "WORK_BLOCK" })).toEqual({
      timezone: "America/Vancouver",
      startLocal: "2027-01-04T09:00",
      endLocal: "2027-01-04T11:00",
    });
  });

  test("has no end for a reminder at a time", () => {
    expect(whenOf({ ...values, type: "REMINDER" })).toEqual({
      timezone: "America/Vancouver",
      startLocal: "2027-01-04T09:00",
    });
  });
});
