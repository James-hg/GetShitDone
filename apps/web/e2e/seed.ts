// Items put into the stub as if saved earlier, or from another device.
import type { APIRequestContext } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { stored, stubHas } from "./stub-control";
import type { Item } from "./stub-api.mjs";

export type Seed = {
  title: string;
  type?: Item["type"];
  // The first day and the day after the last, for an all-day item.
  days?: [string, string];
  // Clock readings. A reminder has no end.
  start?: string;
  end?: string;
  zone?: string;
  category?: string;
};

function item(seed: Seed): Item {
  const { title, type = "EVENT", days, zone = "America/Vancouver" } = seed;
  const start = days ? null : (seed.start ?? "2027-01-04T09:00");
  const end =
    days || type === "REMINDER" ? null : (seed.end ?? "2027-01-04T11:00");
  return {
    id: randomUUID(),
    type,
    title,
    allDay: Boolean(days),
    startDate: days?.[0] ?? null,
    endDate: days?.[1] ?? null,
    timezone: days ? null : zone,
    startLocal: start,
    endLocal: end,
    // The stub works out what it answers from the readings.
    startAt: null,
    endAt: null,
    categoryId: null,
    countsTowardWorkload: false,
    blocksAvailability: !days && type !== "REMINDER",
    description: null,
    location: null,
    version: 0,
  };
}

// Items as if saved earlier.
export async function has(request: APIRequestContext, ...seeds: Seed[]) {
  const { categories, items } = await stored(request);
  const added = seeds.map((seed) => ({
    ...item(seed),
    categoryId:
      categories.find((one) => one.name === seed.category)?.id ?? null,
  }));
  await stubHas(request, { items: [...items, ...added] });
}
