// What the browser tests of PREF-01W cannot show, or cannot set up.
import { onlineManager, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { newQueryClient } from "@/features/session/queryClient";
import { SettingsPage } from "./SettingsPage";

type Answer = () => Response | Promise<Response>;
let answers: Record<string, Answer>;
let calls: string[] = [];

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status });
const broken = () =>
  json(500, { status: 500, code: "INTERNAL", requestId: "req-3" });
const school = {
  id: "1",
  name: "School",
  color: "#2563eb",
  countsTowardWorkload: true,
};

beforeEach(() => {
  calls = [];
  answers = {
    "GET /api/v1/preferences": () => json(200, { timezone: "Europe/Paris" }),
    "GET /api/v1/categories": () => json(200, [school]),
  };
  document.cookie = "csrf=abc";
  vi.stubGlobal("fetch", async (request: Request) => {
    const call = `${request.method} ${new URL(request.url).pathname}`;
    calls.push(call);
    return answers[call]!();
  });
});

afterEach(() => {
  cleanup();
  onlineManager.setOnline(true);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.cookie = "csrf=; max-age=0";
});

function open() {
  render(
    <StrictMode>
      <QueryClientProvider client={newQueryClient()}>
        <SettingsPage />
      </QueryClientProvider>
    </StrictMode>,
  );
}

const zoneSection = () => screen.getByRole("region", { name: "Time zone" });
const categorySection = () =>
  screen.getByRole("region", { name: "Categories" });
const zone = () =>
  screen.findByRole<HTMLSelectElement>("combobox", { name: "Time zone" });
const sent = (method: string) =>
  calls.filter((call) => call.startsWith(method));

test("offers the saved zone even when the browser does not list it", async () => {
  vi.spyOn(Intl, "supportedValuesOf").mockReturnValue([
    "Asia/Calcutta",
    "Europe/Paris",
  ]);
  answers["GET /api/v1/preferences"] = () =>
    json(200, { timezone: "Asia/Kolkata" });
  open();

  const select = await zone();

  expect(select.value).toBe("Asia/Kolkata");
  expect([...select.options].map((option) => option.value)).toEqual([
    "Asia/Calcutta",
    "Asia/Kolkata",
    "Europe/Paris",
  ]);
});

test("asks once, and says a read failed with its reference", async () => {
  answers["GET /api/v1/preferences"] = broken;
  answers["GET /api/v1/categories"] = broken;
  open();
  // Long enough for a first retry, which would be after a second.
  await act(() => new Promise((resolve) => setTimeout(resolve, 1500)));

  expect(calls.toSorted()).toEqual([
    "GET /api/v1/categories",
    "GET /api/v1/preferences",
  ]);
  for (const section of [zoneSection(), categorySection()]) {
    expect(within(section).getByRole("alert").textContent).toContain(
      "Reference: req-3",
    );
  }
});

test("fails, and does not wait, while the browser says it is offline", async () => {
  onlineManager.setOnline(false);
  answers["GET /api/v1/preferences"] = () =>
    Promise.reject(new TypeError("Failed to fetch"));
  open();

  expect(await within(zoneSection()).findByRole("alert")).toBeDefined();
});

test("shows a refused zone beside the list and keeps the choice", async () => {
  answers["PATCH /api/v1/preferences"] = () =>
    json(422, {
      code: "INVALID_FIELDS",
      fieldErrors: [
        { field: "timezone", code: "INVALID_FORMAT", message: "Choose again" },
      ],
    });
  open();
  const select = await zone();
  await userEvent.selectOptions(select, "America/Toronto");

  await userEvent.click(screen.getByRole("button", { name: "Save time zone" }));

  expect(select.value).toBe("America/Toronto");
  expect(select.getAttribute("aria-invalid")).toBe("true");
  const described = select.getAttribute("aria-describedby") ?? "";
  expect(document.getElementById(described)?.textContent).toBe("Choose again");
});

test("shows what the server saved, not what was sent", async () => {
  answers["PATCH /api/v1/preferences"] = () => {
    answers["GET /api/v1/preferences"] = () =>
      json(200, { timezone: "America/New_York" });
    return json(200, { timezone: "America/New_York" });
  };
  open();
  const select = await zone();
  await userEvent.selectOptions(select, "America/Toronto");

  await userEvent.click(screen.getByRole("button", { name: "Save time zone" }));

  await vi.waitFor(() => expect(select.value).toBe("America/New_York"));
});

test("keeps the choice when the saved zone cannot be read back", async () => {
  answers["PATCH /api/v1/preferences"] = () => {
    answers["GET /api/v1/preferences"] = broken;
    return json(200, { timezone: "America/Toronto" });
  };
  open();
  const select = await zone();
  await userEvent.selectOptions(select, "America/Toronto");

  await userEvent.click(screen.getByRole("button", { name: "Save time zone" }));

  expect(await within(zoneSection()).findByRole("alert")).toBeDefined();
  expect(select.value).toBe("America/Toronto");
  expect(zoneStatus()).toBe("");
});

const zoneStatus = () => within(zoneSection()).getByRole("status").textContent;
const saveZone = () =>
  userEvent.click(screen.getByRole("button", { name: /Sav/ }));

// A save that succeeds, after which the zone reads back as sent.
function accept(timezone: string) {
  answers["GET /api/v1/preferences"] = () => json(200, { timezone });
  return json(200, { timezone });
}

async function saveToronto() {
  answers["PATCH /api/v1/preferences"] = () => accept("America/Toronto");
  open();
  const select = await zone();
  await userEvent.selectOptions(select, "America/Toronto");
  await saveZone();
  await vi.waitFor(() => expect(zoneStatus()).toBe("Time zone saved."));
  return select;
}

test("says the zone is saved only once the server has confirmed it", async () => {
  const held = Promise.withResolvers<Response>();
  answers["PATCH /api/v1/preferences"] = () => held.promise;
  open();
  await userEvent.selectOptions(await zone(), "America/Toronto");

  await saveZone();
  expect(zoneStatus()).toBe("");

  await act(async () => held.resolve(accept("America/Toronto")));
  await vi.waitFor(() => expect(zoneStatus()).toBe("Time zone saved."));
});

test("stops saying so when another zone is picked", async () => {
  const select = await saveToronto();

  await userEvent.selectOptions(select, "America/New_York");
  expect(zoneStatus()).toBe("");
  // Picking the saved one again is still not a save.
  await userEvent.selectOptions(select, "America/Toronto");
  expect(zoneStatus()).toBe("");
});

test("stops saying so when a new save starts, and says it again after", async () => {
  await saveToronto();
  const held = Promise.withResolvers<Response>();
  answers["PATCH /api/v1/preferences"] = () => held.promise;

  await saveZone();
  expect(zoneStatus()).toBe("");

  await act(async () => held.resolve(accept("America/Toronto")));
  await vi.waitFor(() => expect(zoneStatus()).toBe("Time zone saved."));
});

test("does not say saved for a zone picked while the save was out", async () => {
  const held = Promise.withResolvers<Response>();
  answers["PATCH /api/v1/preferences"] = () => held.promise;
  open();
  const select = await zone();
  await userEvent.selectOptions(select, "America/Toronto");
  await saveZone();

  await userEvent.selectOptions(select, "America/New_York");
  await act(async () => held.resolve(accept("America/Toronto")));
  await vi.waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Save time zone" }),
    ).toBeDefined(),
  );

  expect(zoneStatus()).toBe("");
  expect(select.value).toBe("America/New_York");
});

test.each<[string, Answer]>([
  [
    "is refused",
    () =>
      json(422, {
        code: "INVALID_FIELDS",
        fieldErrors: [{ field: "timezone", message: "Choose again" }],
      }),
  ],
  ["fails on the server", broken],
  ["cannot be sent", () => Promise.reject(new TypeError("Failed to fetch"))],
])("does not say saved when a save %s", async (_name, failure) => {
  await saveToronto();
  answers["PATCH /api/v1/preferences"] = failure;

  await saveZone();

  expect(await within(zoneSection()).findByRole("alert")).toBeDefined();
  expect(zoneStatus()).toBe("");
});

test("does not show a new category before the list has it", async () => {
  answers["POST /api/v1/categories"] = () => json(201, school);
  open();
  const add = await screen.findByRole("form", { name: "Add a category" });
  const name = within(add).getByLabelText<HTMLInputElement>("Name");
  fireEvent.change(name, { target: { value: "Gym" } });
  const list = Promise.withResolvers<Response>();
  answers["GET /api/v1/categories"] = () => list.promise;

  await userEvent.click(
    within(add).getByRole("button", { name: "Add category" }),
  );

  expect(screen.queryByText("Gym")).toBeNull();
  expect(name.value).toBe("Gym");
  await act(async () =>
    list.resolve(json(200, [{ ...school, id: "2", name: "Gym" }, school])),
  );
  expect(await screen.findByText("Gym")).toBeDefined();
  await vi.waitFor(() => expect(name.value).toBe(""));
});

test("asks for a name before sending anything", async () => {
  open();
  const add = await screen.findByRole("form", { name: "Add a category" });

  await userEvent.click(
    within(add).getByRole("button", { name: "Add category" }),
  );

  const name = within(add).getByLabelText("Name");
  expect(within(add).getByText("Enter a name")).toBeDefined();
  expect(document.activeElement).toBe(name);
  expect(sent("POST")).toEqual([]);
});
