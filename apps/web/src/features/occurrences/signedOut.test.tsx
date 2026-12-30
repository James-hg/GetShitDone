// CAL-02W case 13: nothing that was read stays behind, on screen or in memory.
import type { QueryClient } from "@tanstack/react-query";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { SignedInShell } from "@/features/session/SignedInShell";
import { TodayPage } from "@/features/today/TodayPage";

const replacePage = vi.hoisted(() => vi.fn());
vi.mock("@/features/session/replacePage", () => ({ replacePage }));
vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

// The frame makes the cache. Keep hold of it, to look inside afterwards.
const clients = vi.hoisted(() => [] as QueryClient[]);
vi.mock("@/features/session/queryClient", async (original) => {
  const real =
    await original<typeof import("@/features/session/queryClient")>();
  return {
    newQueryClient() {
      const client = real.newQueryClient();
      clients.push(client);
      return client;
    },
  };
});

async function answer(request: Request) {
  const path = new URL(request.url).pathname;
  const day = new URL(request.url).searchParams.get("from");
  const bodies: Record<string, unknown> = {
    "/api/v1/me": { id: "1", displayName: "Sam" },
    "/api/v1/categories": [],
    "/api/v1/occurrences": [
      {
        itemId: "1",
        occurrenceKey: "once",
        type: "EVENT",
        title: "Private title",
        categoryId: null,
        startAt: `${day}T09:00:00+00:00`,
        endAt: `${day}T10:00:00+00:00`,
        startLocal: `${day}T09:00`,
        endLocal: `${day}T10:00`,
        timezone: "UTC",
      },
    ],
    "/api/v1/auth/logout": {},
  };
  return new Response(JSON.stringify(bodies[path]), { status: 200 });
}

beforeEach(() => {
  clients.length = 0;
  replacePage.mockReset();
  document.cookie = "csrf=abc";
  vi.stubGlobal("fetch", answer);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  document.cookie = "csrf=; max-age=0";
});

async function open() {
  render(
    <StrictMode>
      <SignedInShell>
        <TodayPage />
      </SignedInShell>
    </StrictMode>,
  );
  await screen.findByRole("article", { name: /Private title/ });
}

// Everything every cache holds, wherever it came from.
const held = () =>
  JSON.stringify(
    clients.flatMap((client) =>
      client
        .getQueryCache()
        .getAll()
        .map((query) => query.state.data),
    ),
  );

function expectNoTitle() {
  expect(document.documentElement.outerHTML).not.toContain("Private title");
  expect(held()).not.toContain("Private title");
}

test("holds the title while it is shown", async () => {
  await open();

  expect(held()).toContain("Private title");
});

test("drops it on logging out", async () => {
  await open();

  await userEvent.click(screen.getByRole("button", { name: "Log out" }));

  await vi.waitFor(() => expect(replacePage).toHaveBeenCalledWith("/login"));
  expectNoTitle();
});

test("drops it when the page is put away, even mid-read", async () => {
  await open();
  const late = Promise.withResolvers<void>();
  vi.stubGlobal("fetch", async (request: Request) => {
    await late.promise;
    return answer(request);
  });
  await act(async () => void window.dispatchEvent(new Event("focus")));

  await act(async () => void window.dispatchEvent(new Event("pagehide")));
  await act(async () => late.resolve());

  expectNoTitle();
});
