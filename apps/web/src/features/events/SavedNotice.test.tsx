import { QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { newQueryClient } from "@/features/session/queryClient";
import { ANNOUNCE_AFTER_MS, rememberSaved, SavedNotice } from "./SavedNotice";
import type { Origin } from "./pages";

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const client = newQueryClient();
const open = (page: Origin) =>
  render(
    <StrictMode>
      <QueryClientProvider client={client}>
        <SavedNotice page={page} />
      </QueryClientProvider>
    </StrictMode>,
  );
const said = () => screen.getByRole("status").textContent;
const later = () => act(() => vi.advanceTimersByTimeAsync(ANNOUNCE_AFTER_MS));

test("fills an empty live region, once, on the page saved from", async () => {
  rememberSaved(client, "calendar", "Java lecture");
  open("today");
  await later();
  expect(said()).toBe("");
  cleanup();

  const first = open("calendar");
  // Empty at first, so that what appears in it is announced.
  expect(said()).toBe("");
  await later();
  expect(said()).toBe("Java lecture was saved.");
  first.unmount();

  open("calendar");
  await later();
  expect(said()).toBe("");
});
