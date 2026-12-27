import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { CalendarPage } from "./CalendarPage";

test("shows the Calendar heading", () => {
  render(<CalendarPage />);

  expect(screen.getByRole("heading", { name: "Calendar" })).toBeDefined();
});
