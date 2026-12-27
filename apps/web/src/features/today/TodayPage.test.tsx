import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { TodayPage } from "./TodayPage";

test("shows the Today heading", () => {
  render(<TodayPage />);

  expect(screen.getByRole("heading", { name: "Today" })).toBeDefined();
});
