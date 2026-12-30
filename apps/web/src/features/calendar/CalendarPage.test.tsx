import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { newQueryClient } from "@/features/session/queryClient";
import { CalendarPage } from "./CalendarPage";

afterEach(cleanup);

const open = () =>
  render(
    <QueryClientProvider client={newQueryClient()}>
      <CalendarPage />
    </QueryClientProvider>,
  );

test("shows the Calendar heading", () => {
  open();

  expect(screen.getByRole("heading", { name: "Calendar" })).toBeDefined();
});

test("offers to add an event, saying only which page it was", () => {
  open();

  const link = screen.getByRole("link", { name: "Add event" });
  expect(link.getAttribute("href")).toBe("/events/new?from=calendar");
});
