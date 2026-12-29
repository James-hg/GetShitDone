import { expect, test } from "vitest";
import { nextPath } from "./nextPath";

const ORIGIN = "http://localhost:4310";

test.each([
  "/",
  "/calendar",
  "/calendar?week=2#monday",
  "/search?q=//example.com",
  "/loginhistory",
])("follows %j", (next) => {
  expect(nextPath(next, ORIGIN)).toBe(next);
});

test.each([
  null,
  "",
  "calendar",
  "//example.com",
  // Another site is refused outright, not followed as this site's /calendar.
  "//example.com/calendar",
  "/\\example.com",
  "\\\\example.com",
  "https://example.com",
  "HTTPS://example.com",
  `${ORIGIN}/calendar`,
  "javascript:alert(1)",
  " //example.com",
  // Not addresses at all: reading them throws.
  "//[",
  "//exa mple.com",
  // The browser drops tabs and newlines, leaving "//example.com".
  "/\t/example.com",
  "/\n/example.com",
  // These resolve to a path that itself starts with two slashes.
  "/.//example.com",
  "/..//example.com",
  "/%2e//example.com",
  // In the app's address space, but not a page to return to.
  "/login",
  "/login?next=%2Fcalendar",
  "/api/v1/me",
])("goes to Today instead of %j", (next) => {
  expect(nextPath(next, ORIGIN)).toBe("/");
});
