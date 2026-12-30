import { act, cleanup, renderHook } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useDevice } from "./useDevice";

beforeEach(() => {
  vi.stubEnv("TZ", "America/Toronto");
  vi.useFakeTimers();
  // Read on the device's clock, as the constructor with numbers does.
  vi.setSystemTime(new Date(2027, 0, 4, 23, 59));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const read = () => renderHook(() => useDevice(), { wrapper: StrictMode });
const later = (milliseconds: number) =>
  act(() => vi.advanceTimersByTimeAsync(milliseconds));

test("moves to the next date at midnight, and again the next night", async () => {
  const { result } = read();
  expect(result.current).toEqual({
    today: "2027-01-04",
    zone: "America/Toronto",
  });

  await later(30_000);
  expect(result.current.today).toBe("2027-01-04");
  await later(31_000);
  expect(result.current.today).toBe("2027-01-05");
  await later(24 * 60 * 60 * 1000);
  expect(result.current.today).toBe("2027-01-06");
});

// A sleeping device's timer has not run when it wakes.
test.each(["focus", "pageshow", "visibilitychange"])(
  "reads the date and zone again on %s",
  async (event) => {
    const { result } = read();

    vi.stubEnv("TZ", "Asia/Tokyo");
    vi.setSystemTime(new Date(2027, 0, 9, 8));
    await act(async () => void window.dispatchEvent(new Event(event)));

    expect(result.current).toEqual({ today: "2027-01-09", zone: "Asia/Tokyo" });
  },
);

// Travel can change the zone without changing the date.
test("notices a new zone on the same date", async () => {
  const { result } = read();

  vi.stubEnv("TZ", "America/Vancouver");
  await act(async () => void window.dispatchEvent(new Event("focus")));

  expect(result.current).toEqual({
    today: "2027-01-04",
    zone: "America/Vancouver",
  });
});

test("stops listening once it is gone", () => {
  const { unmount } = read();

  unmount();

  expect(vi.getTimerCount()).toBe(0);
});
