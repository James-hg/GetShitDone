// What the browser tests of CAL-03W cannot time exactly.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Offer } from "./OfferUndo";
import { OUTCOME_SECONDS, UndoMessage } from "./UndoMessage";

beforeEach(() => {
  vi.useFakeTimers();
  document.cookie = "csrf=abc";
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.cookie = "csrf=; max-age=0";
});

const offer: Offer = { token: "1", seconds: 30, message: "Lab was deleted." };

function open(shown: Offer) {
  const client = new QueryClient();
  const element = (of: Offer) => (
    <QueryClientProvider client={client}>
      <UndoMessage offer={of} />
    </QueryClientProvider>
  );
  const view = render(element(shown));
  return (next: Offer) => view.rerender(element(next));
}

const wait = (seconds: number) =>
  act(() => vi.advanceTimersByTimeAsync(seconds * 1000));
const button = () => screen.queryByRole("button", { name: "Undo" });

test("goes after exactly the seconds it was given", async () => {
  open({ ...offer, seconds: 7 });

  await wait(6.9);
  expect(button()).not.toBeNull();
  await wait(0.2);

  expect(button()).toBeNull();
  expect(screen.queryByText(offer.message)).toBeNull();
});

test("starts the time again for a newer offer, in the same live region", async () => {
  const next = open(offer);
  const region = screen.getByText(offer.message);
  await wait(20);

  next({ ...offer, token: "2", message: "Gym was deleted." });
  await wait(20);

  expect(region.textContent).toBe("Gym was deleted.");
  expect(region.getAttribute("aria-live")).toBe("polite");
});

test("says Undone for a while, then goes", async () => {
  vi.stubGlobal("fetch", async () => new Response(null, { status: 204 }));
  open(offer);

  await act(async () => fireEvent.click(button()!));

  expect(screen.getByText("Undone.")).toBeDefined();
  await wait(OUTCOME_SECONDS + 0.1);
  expect(screen.queryByText("Undone.")).toBeNull();
});
