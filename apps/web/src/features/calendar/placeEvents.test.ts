// @vitest-environment node
import { expect, test } from "vitest";
import {
  DAY_MINUTES,
  type Place,
  placeEvents,
  SHORTEST_DRAWN,
  type Span,
} from "./placeEvents";

const at = (hour: number, minute = 0) => hour * 60 + minute;
const span = (start: number, end: number): Span => ({ start, end });
const columns = (spans: Span[]) =>
  placeEvents(spans).map(({ column, columns }) => `${column} of ${columns}`);

test("gives the whole width to events that do not meet", () => {
  expect(
    columns([span(at(9), at(10)), span(at(10), at(11)), span(at(13), at(14))]),
  ).toEqual(["0 of 1", "0 of 1", "0 of 1"]);
});

test("puts two that overlap side by side, and leaves a third alone", () => {
  expect(
    columns([span(at(9), at(11)), span(at(10), at(12)), span(at(14), at(15))]),
  ).toEqual(["0 of 2", "1 of 2", "0 of 1"]);
});

test("shares the width through a chain, reusing a column once free", () => {
  expect(
    columns([span(at(9), at(11)), span(at(10), at(13)), span(at(11), at(12))]),
  ).toEqual(["0 of 2", "1 of 2", "0 of 2"]);
});

test("answers in the order asked, whatever it is", () => {
  expect(
    columns([span(at(10), at(12)), span(at(9), at(11)), span(at(9), at(13))]),
  ).toEqual(["2 of 3", "1 of 3", "0 of 3"]);
});

test("draws a very short event tall enough, and keeps others off it", () => {
  const places = placeEvents([
    span(at(9), at(9, 5)),
    span(at(9, 10), at(9, 15)),
  ]);

  expect(places.map(({ length }) => length)).toEqual([
    SHORTEST_DRAWN,
    SHORTEST_DRAWN,
  ]);
  // Neither would have met the other if drawn to its own length.
  expect(places.map(({ column }) => column)).toEqual([0, 1]);
});

test("keeps an event just before midnight inside the day", () => {
  expect(placeEvents([span(at(23, 50), at(23, 55))])[0]).toMatchObject({
    top: DAY_MINUTES - SHORTEST_DRAWN,
    length: SHORTEST_DRAWN,
  });
});

test("draws an end that is not after its start as very short", () => {
  expect(placeEvents([span(at(1, 30), at(1))])[0]).toMatchObject({
    top: at(1, 30),
    length: SHORTEST_DRAWN,
  });
});

// Many arrangements, the same on every run.
test("never lets two boxes cover each other", () => {
  let seed = 7;
  const random = (below: number) => {
    seed = (seed * 48271) % 2147483647;
    return seed % below;
  };
  const covers = (a: Place, b: Place) =>
    a.top < b.top + b.length &&
    b.top < a.top + a.length &&
    // Compared as fractions of the day's width.
    a.column / a.columns < (b.column + 1) / b.columns &&
    b.column / b.columns < (a.column + 1) / a.columns;

  for (let round = 0; round < 500; round++) {
    const spans = Array.from({ length: 2 + random(12) }, () => {
      const start = random(DAY_MINUTES);
      return span(start, Math.min(start + 1 + random(200), DAY_MINUTES));
    });
    const places = placeEvents(spans);

    expect(places).toHaveLength(spans.length);
    for (const [index, one] of places.entries()) {
      expect(one.top + one.length).toBeLessThanOrEqual(DAY_MINUTES);
      expect(one.column).toBeLessThan(one.columns);
      for (const other of places.slice(index + 1)) {
        expect(covers(one, other)).toBe(false);
      }
    }
  }
});

test("places nothing when there is nothing", () => {
  expect(placeEvents([])).toEqual([]);
});
