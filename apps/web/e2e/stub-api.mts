// A stand-in for the API that answers with the examples in the contract.
// Playwright starts it beside the web app. Types are checked against the
// generated schema, so a contract change that breaks an example is noticed.
import { createHash, randomUUID } from "node:crypto";
import {
  createServer,
  type IncomingHttpHeaders,
  type ServerResponse,
} from "node:http";
import type { components } from "../src/api/schema";

type Schemas = components["schemas"];

// Stopgap until CAL-09W: only events with times.
type Times = { timezone: string; startLocal: string; endLocal: string };
export type Item = Schemas["Item"] & Times;

// How each operation answers. A test changes only what it needs.
export type Behaviour = {
  register:
    "created" | "invalidFields" | "invitationInvalid" | "unknownCode" | "hold";
  login: "ok" | "badCredentials" | "tooManyAttempts" | "fails";
  me: "ok" | "fails" | "hold";
  logout: "ok" | "fails";
  // Settings and categories: reading them, and changing them.
  reads: "ok" | "fails";
  writes: "ok" | "fails" | "hold";
  // Saving, changing and deleting an event. "loseAnswer" does it, and then
  // what the forwarding answers takes the place of the API's answer.
  // "loseRequest" answers the same way to a change or deletion that it never
  // does, as if the request had not arrived.
  items: "ok" | "hold" | "loseAnswer" | "loseRequest";
  // Reading one event.
  itemReads: "ok" | "fails";
  undo: "ok" | "loseAnswer";
  // Reading what appears between two dates.
  occurrences: "ok" | "fails" | "hold" | "tooMany";
};

// What the account has, which a test can also set.
export type Data = {
  timezone: string;
  categories: Schemas["Category"][];
  items: Item[];
};

export type RecordedRequest = {
  method: string;
  path: string;
  headers: IncomingHttpHeaders;
  body: string;
};

const requestId = "0b9c6f0e-6f3f-4c0b-8f63-0a1d5a5b8f10";
const account: Schemas["AccountSummary"] = {
  id: "5f0c8a52-6d0f-4f0e-9a55-0c5d3c1f7b11",
  email: "sam@example.com",
  displayName: "Sam",
};

const usual: Behaviour = {
  register: "created",
  login: "ok",
  me: "ok",
  logout: "ok",
  reads: "ok",
  writes: "ok",
  items: "ok",
  itemReads: "ok",
  undo: "ok",
  occurrences: "ok",
};

// A new account's categories.
const startingData = (): Data => ({
  timezone: "America/Vancouver",
  categories: [
    category("School", "#2563eb", true),
    category("Work", "#b45309", true),
    category("Personal", "#7c3aed", false),
    category("Health", "#15803d", false),
  ],
  items: [],
});

function category(
  name: string,
  color: string,
  countsTowardWorkload: boolean,
): Schemas["Category"] {
  return { id: randomUUID(), name, color, countsTowardWorkload };
}

let behaviour = { ...usual };
let data = startingData();
let recorded: RecordedRequest[] = [];
// What to do with each held request once a test releases it.
let held: (() => void)[] = [];
// The ids of the sessions that are still good.
const sessions = new Set<string>();
// The keys that saved something, with what they saved.
const keys = new Map<string, { digest: string; itemId: string }>();

// A change or deletion that can be undone.
type Kept = {
  token: string;
  at: number;
  undone: boolean;
  // Each item as it was, and the version it must still have. "after" is null
  // where the item was deleted.
  items: { before: Item; after: number | null }[];
  category?: Schemas["Category"];
};
// Every one of them, by its token. As in the API, a later change does not
// forget an earlier one.
const undos = new Map<string, Kept>();
// How long the API offers an undo, and how long it allows.
const UNDO_SECONDS = 30;
const UNDO_ALLOWED_MS = 40_000;

function sendProblem(
  response: ServerResponse,
  status: number,
  code: string,
  title: string,
  fieldErrors: Schemas["FieldError"][] = [],
) {
  const problem: Schemas["Problem"] = {
    status,
    code,
    title,
    fieldErrors,
    requestId,
  };
  response.writeHead(status, {
    "Content-Type": "application/problem+json",
    "X-Request-Id": requestId,
  });
  response.end(JSON.stringify(problem));
}

function sendCreated(response: ServerResponse) {
  response.writeHead(201, {
    "Content-Type": "application/json",
    Location: "/api/v1/me",
    "X-Request-Id": requestId,
  });
  response.end(JSON.stringify(account));
}

function releaseHeld() {
  held.forEach((answer) => answer());
  held = [];
}

function register(response: ServerResponse) {
  switch (behaviour.register) {
    case "created":
      return sendCreated(response);
    case "hold":
      held.push(() => sendCreated(response));
      return;
    case "invitationInvalid":
      return sendProblem(
        response,
        422,
        "INVITATION_INVALID",
        "This invitation cannot be used",
      );
    case "invalidFields":
      // Not in the order of the form, so that a test can tell the two apart.
      return sendProblem(
        response,
        422,
        "INVALID_FIELDS",
        "Some fields need attention",
        [
          {
            field: "password",
            code: "TOO_SHORT",
            message: "Use at least 15 characters",
          },
          {
            field: "email",
            code: "INVALID_FORMAT",
            message: "Enter a valid email address",
          },
        ],
      );
    case "unknownCode":
      return sendProblem(response, 503, "SOMETHING_NEW", "Something new");
  }
}

function cookie(header: string | undefined, name: string) {
  return header
    ?.split("; ")
    .find((pair) => pair.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}

const csrfCookie = () => `csrf=${randomUUID()}; Path=/; SameSite=Lax`;

function sendUnauthenticated(response: ServerResponse) {
  sendProblem(response, 401, "UNAUTHENTICATED", "Log in to continue");
}

// What the forwarding itself answers when the API cannot be reached.
function sendProxyError(response: ServerResponse) {
  response.writeHead(500, { "Content-Type": "text/plain" });
  response.end("Internal Server Error");
}

function getMe(response: ServerResponse, session: string | undefined) {
  if (behaviour.me === "fails") return sendProxyError(response);

  const answer = () => {
    if (!session || !sessions.has(session)) {
      return sendUnauthenticated(response);
    }
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify(account));
  };
  if (behaviour.me === "hold") held.push(answer);
  else answer();
}

function logIn(response: ServerResponse) {
  switch (behaviour.login) {
    case "ok": {
      const session = randomUUID();
      sessions.add(session);
      // Two cookies, as from the API, to show that forwarding keeps both.
      response.writeHead(200, {
        "Content-Type": "application/json",
        "Set-Cookie": [
          `session=${session}; Path=/; SameSite=Lax; HttpOnly`,
          csrfCookie(),
        ],
      });
      return response.end(JSON.stringify(account));
    }
    case "badCredentials":
      return sendProblem(
        response,
        401,
        "BAD_CREDENTIALS",
        "The email or password is wrong",
      );
    case "tooManyAttempts":
      response.setHeader("Retry-After", "900");
      return sendProblem(response, 429, "TOO_MANY_ATTEMPTS", "Try later");
    case "fails":
      return sendProxyError(response);
  }
}

function logOut(response: ServerResponse, session: string | undefined) {
  if (!session || !sessions.has(session)) return sendUnauthenticated(response);
  if (behaviour.logout === "fails") return sendProxyError(response);

  sessions.delete(session);
  response.writeHead(204, {
    "Set-Cookie": "session=; Path=/; Max-Age=0; SameSite=Lax; HttpOnly",
  });
  response.end();
}

function sendJson(response: ServerResponse, status: number, body: object) {
  response.writeHead(status, {
    "Content-Type": "application/json",
    "X-Request-Id": requestId,
  });
  response.end(JSON.stringify(body));
}

function sendInvalid(
  response: ServerResponse,
  fieldErrors: Schemas["FieldError"][],
) {
  sendProblem(
    response,
    422,
    "INVALID_FIELDS",
    "Some fields need attention",
    fieldErrors,
  );
}

// A region name such as America/Vancouver, not an offset such as +02:00.
function isZone(name: string) {
  if (/^[+-]/.test(name)) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

function changePreferences(response: ServerResponse, body: string) {
  const { timezone } = JSON.parse(body) as Schemas["PreferencesChange"];
  if (timezone != null) {
    if (!isZone(timezone)) {
      return sendInvalid(response, [
        {
          field: "timezone",
          code: "INVALID_FORMAT",
          message: "Choose a time zone from the list",
        },
      ]);
    }
    data.timezone = timezone;
  }
  sendJson(response, 200, { timezone: data.timezone });
}

// Creates when there is no "existing", and otherwise changes it. An omitted or
// null field is left alone.
function saveCategory(
  response: ServerResponse,
  body: string,
  existing?: Schemas["Category"],
) {
  const change = JSON.parse(body) as Schemas["CategoryChange"];
  const errors: Schemas["FieldError"][] = [];
  const name = change.name?.normalize("NFC").trim();
  const color = change.color?.toLowerCase();

  if (name === "") {
    errors.push({ field: "name", code: "REQUIRED", message: "Enter a name" });
  } else if (name && [...name].length > 50) {
    errors.push({
      field: "name",
      code: "TOO_LONG",
      message: "Use at most 50 characters",
    });
  } else if (
    name &&
    data.categories.some(
      (one) =>
        one !== existing && one.name.toLowerCase() === name.toLowerCase(),
    )
  ) {
    errors.push({
      field: "name",
      code: "ALREADY_USED",
      message: "You already have a category with this name",
    });
  }
  if (color !== undefined && !/^#[0-9a-f]{6}$/.test(color)) {
    errors.push({
      field: "color",
      code: "INVALID_FORMAT",
      message: "Choose a color",
    });
  }
  if (errors.length > 0) return sendInvalid(response, errors);

  const saved = existing ?? category("", "", false);
  saved.name = name ?? saved.name;
  saved.color = color ?? saved.color;
  saved.countsTowardWorkload =
    change.countsTowardWorkload ?? saved.countsTowardWorkload;
  if (!existing) data.categories.push(saved);
  sendJson(response, existing ? 200 : 201, saved);
}

function keep(items: Kept["items"], category?: Schemas["Category"]) {
  const kept = {
    token: randomUUID(),
    at: Date.now(),
    undone: false,
    items,
    category,
  };
  undos.set(kept.token, kept);
  return { token: kept.token, seconds: UNDO_SECONDS };
}

const available = (kept: Kept) =>
  !kept.undone && Date.now() - kept.at <= UNDO_ALLOWED_MS;

// The undo of the change or deletion of one item that "found" picks, if it can
// still be used. For answering a request that is sent again.
function offeredAgain(
  id: string,
  found: (item: Kept["items"][number]) => boolean,
) {
  const kept = [...undos.values()].find(
    (one) =>
      available(one) &&
      !one.category &&
      one.items[0]?.before.id === id &&
      found(one.items[0]),
  );
  return kept ? { token: kept.token, seconds: UNDO_SECONDS } : null;
}

function deleteCategory(
  response: ServerResponse,
  category: Schemas["Category"],
) {
  data.categories = data.categories.filter((one) => one !== category);
  const changed = data.items
    .filter((item) => item.categoryId === category.id)
    .map((item) => {
      const before = { ...item };
      item.categoryId = null;
      item.version += 1;
      return { before, after: item.version };
    });
  sendJson(response, 200, { undo: keep(changed, category) });
}

// All of it goes back, or none.
function undo(response: ServerResponse, body: string) {
  const { token } = JSON.parse(body) as Schemas["UndoRequest"];
  const unavailable = () =>
    sendProblem(response, 409, "UNDO_UNAVAILABLE", "Cannot undo");
  const kept = undos.get(token);
  if (!kept) return unavailable();
  const done = () =>
    behaviour.undo === "loseAnswer"
      ? sendProxyError(response)
      : response.writeHead(204).end();
  if (kept.undone) return done();

  const { items, category } = kept;
  const changedSince = items.some(
    ({ before, after }) =>
      data.items.find((one) => one.id === before.id)?.version !==
      (after ?? undefined),
  );
  const nameTaken =
    category &&
    data.categories.some(
      (one) => one.name.toLowerCase() === category.name.toLowerCase(),
    );
  if (!available(kept) || changedSince || nameTaken) {
    return unavailable();
  }

  if (category) data.categories.push(category);
  for (const { before, after } of items) {
    const gone = !data.categories.some((one) => one.id === before.categoryId);
    const restored = {
      ...before,
      categoryId: gone ? null : before.categoryId,
      // Higher than any version it has had.
      version: (after ?? before.version) + 1,
    };
    data.items = [
      ...data.items.filter((one) => one.id !== before.id),
      restored,
    ];
  }
  kept.undone = true;
  done();
}

// Everything under /preferences and /categories, all of which needs a session.
function settings(
  response: ServerResponse,
  session: string | undefined,
  method: string,
  path: string,
  body: string,
) {
  if (!session || !sessions.has(session)) return sendUnauthenticated(response);

  const answer = () => {
    const way = method === "GET" ? behaviour.reads : behaviour.writes;
    if (way === "fails") return sendProxyError(response);

    if (path === "/api/v1/preferences") {
      if (method === "GET") {
        return sendJson(response, 200, { timezone: data.timezone });
      }
      if (method === "PATCH") return changePreferences(response, body);
    } else if (path === "/api/v1/categories") {
      if (method === "GET") {
        const byName = data.categories.toSorted((a, b) =>
          a.name.toLowerCase().localeCompare(b.name.toLowerCase()),
        );
        return sendJson(response, 200, byName);
      }
      if (method === "POST") return saveCategory(response, body);
    } else {
      const id = path.slice("/api/v1/categories/".length);
      const found = data.categories.find((one) => one.id === id);
      if (method === "PATCH" || method === "DELETE") {
        if (!found) {
          return sendProblem(response, 404, "NOT_FOUND", "Not found");
        }
        if (method === "PATCH") return saveCategory(response, body, found);
        return deleteCategory(response, found);
      }
    }
    response.writeHead(404).end();
  };
  if (method !== "GET" && behaviour.writes === "hold") held.push(answer);
  else answer();
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HOUR = 3_600_000;

// What a clock in the zone reads at an instant, written as if it were in UTC.
function reading(instant: number, zone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(instant);
  const get = (type: string) => parts.find((one) => one.type === type)!.value;
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

const asUtc = (local: string) => Date.parse(`${local}Z`);

// The first instant at which the zone's clocks read this, or null if they skip
// it. A time that happens twice means the earlier one.
function instantOf(local: string, zone: string): number | null {
  const instants = [-24 * HOUR, 24 * HOUR]
    .map((away) => {
      const near = asUtc(local) + away;
      return asUtc(local) - (asUtc(reading(near, zone)) - near);
    })
    .filter((instant) => reading(instant, zone) === local);
  return instants.length > 0 ? Math.min(...instants) : null;
}

// An instant as written in a zone, such as 2027-01-04T09:00:00-07:00.
function written(instant: number, zone: string) {
  const local = reading(instant, zone);
  const offset = (asUtc(local) - instant) / 60_000;
  const two = (value: number) => String(value).padStart(2, "0");
  const size = Math.abs(offset);
  return `${local}:00${offset < 0 ? "-" : "+"}${two(Math.floor(size / 60))}:${two(size % 60)}`;
}

// A date and time that could be on a calendar somewhere.
const isReading = (local: string) =>
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local) &&
  !Number.isNaN(asUtc(local)) &&
  new Date(asUtc(local)).toISOString().startsWith(local);

function timeError(
  field: "startLocal" | "endLocal",
  local: string,
  zone: string | undefined,
): Schemas["FieldError"] | undefined {
  if (!isReading(local)) {
    return { field, code: "INVALID_FORMAT", message: "Enter a date and time" };
  }
  if (local < "2000" || local >= "2101") {
    return {
      field,
      code: "OUT_OF_RANGE",
      message: "Use a year from 2000 to 2100",
    };
  }
  if (zone && instantOf(local, zone) === null) {
    let later = asUtc(local);
    let suggestion = local;
    while (instantOf(suggestion, zone) === null) {
      later += HOUR;
      suggestion = new Date(later).toISOString().slice(0, 16);
    }
    return {
      field,
      code: "TIME_DOES_NOT_EXIST",
      message: "The clocks skip this time",
      suggestion,
    };
  }
}

// Plain text as the API saves it: blank is nothing.
const tidy = (text: string | null | undefined) =>
  text?.normalize("NFC").replace(/\r\n?/g, "\n").trim() || null;

// What is wrong with an item as it would be saved.
function itemErrors(item: {
  title: string;
  timezone: string;
  startLocal: string;
  endLocal: string;
  categoryId: string | null;
  location?: string | null;
  description?: string | null;
}): Schemas["FieldError"][] {
  const errors: Schemas["FieldError"][] = [];
  const zone = isZone(item.timezone) ? item.timezone : undefined;
  const tooLong = (field: string, text: string | null, most: number) => {
    if (text && [...text].length > most) {
      errors.push({
        field,
        code: "TOO_LONG",
        message: `Use at most ${most} characters`,
      });
    }
  };
  if (item.title === "") {
    errors.push({ field: "title", code: "REQUIRED", message: "Enter a title" });
  }
  tooLong("title", item.title, 255);
  if (!zone) {
    errors.push({
      field: "timezone",
      code: "INVALID_FORMAT",
      message: "Choose a time zone from the list",
    });
  }
  const start = timeError("startLocal", item.startLocal, zone);
  const end = timeError("endLocal", item.endLocal, zone);
  if (start) errors.push(start);
  if (end) errors.push(end);
  else if (!start && item.endLocal <= item.startLocal) {
    errors.push({
      field: "endLocal",
      code: "NOT_AFTER_START",
      message: "Choose an end after the start",
    });
  }
  if (
    item.categoryId !== null &&
    !data.categories.some((one) => one.id === item.categoryId)
  ) {
    errors.push({
      field: "categoryId",
      code: "UNKNOWN",
      message: "Choose a category from the list",
    });
  }
  tooLong("location", tidy(item.location), 255);
  tooLong("description", tidy(item.description), 5000);
  return errors;
}

// The instants of an item's clock readings, written in its own zone.
const instants = (startLocal: string, endLocal: string, zone: string) => ({
  startAt: written(instantOf(startLocal, zone)!, zone),
  endAt: written(instantOf(endLocal, zone)!, zone),
});

function createItem(
  response: ServerResponse,
  key: string | string[] | undefined,
  body: string,
) {
  if (typeof key !== "string" || !UUID.test(key)) {
    return sendProblem(response, 400, "BAD_REQUEST", "Send an Idempotency-Key");
  }
  const sent = JSON.parse(body) as Schemas["NewItem"] & Times;
  const title = sent.title.normalize("NFC").trim();
  const categoryId = sent.categoryId ?? null;
  const digest = createHash("sha256")
    .update(
      JSON.stringify([
        sent.type,
        title,
        sent.timezone,
        sent.startLocal,
        sent.endLocal,
        categoryId,
        sent.countsTowardWorkload ?? null,
        tidy(sent.location),
        tidy(sent.description),
      ]),
    )
    .digest("hex");

  const send = (item: Item) => {
    response.writeHead(201, {
      "Content-Type": "application/json",
      Location: `/api/v1/items/${item.id}`,
      ETag: '"0"',
      "X-Request-Id": requestId,
    });
    response.end(JSON.stringify(item));
  };

  const before = keys.get(key);
  if (before) {
    const item = data.items.find((one) => one.id === before.itemId);
    if (before.digest === digest && item) return send(item);
    return sendProblem(response, 409, "ALREADY_SAVED", "Already saved");
  }

  const errors = itemErrors({
    ...sent,
    title,
    categoryId,
  });
  if (sent.type !== "EVENT") {
    errors.unshift({ field: "type", code: "UNKNOWN", message: "Unknown type" });
  }
  // A refused request does not use up its key.
  if (errors.length > 0) return sendInvalid(response, errors);

  const item: Item = {
    id: randomUUID(),
    type: "EVENT",
    title,
    allDay: false,
    startDate: null,
    endDate: null,
    timezone: sent.timezone,
    startLocal: sent.startLocal,
    endLocal: sent.endLocal,
    ...instants(sent.startLocal, sent.endLocal, sent.timezone),
    categoryId,
    countsTowardWorkload:
      sent.countsTowardWorkload ??
      data.categories.find((one) => one.id === categoryId)
        ?.countsTowardWorkload ??
      false,
    blocksAvailability: sent.blocksAvailability ?? true,
    description: tidy(sent.description),
    location: tidy(sent.location),
    version: 0,
  };
  data.items.push(item);
  keys.set(key, { digest, itemId: item.id });
  if (behaviour.items === "loseAnswer") return sendProxyError(response);
  send(item);
}

function items(
  response: ServerResponse,
  session: string | undefined,
  key: string | string[] | undefined,
  body: string,
) {
  if (!session || !sessions.has(session)) return sendUnauthenticated(response);
  const answer = () => createItem(response, key, body);
  if (behaviour.items === "hold") held.push(answer);
  else answer();
}

// The version that If-Match names, such as "4" in quotes.
function versionIn(response: ServerResponse, header: string | undefined) {
  if (header === undefined) {
    sendProblem(response, 428, "VERSION_REQUIRED", "Send If-Match");
    return;
  }
  const found = /^"(\d+)"$/.exec(header);
  if (!found) {
    sendProblem(response, 400, "MALFORMED_REQUEST", "Bad If-Match");
    return;
  }
  return Number(found[1]);
}

const notFound = (response: ServerResponse) =>
  sendProblem(response, 404, "NOT_FOUND", "Not found");

const changedSince = (response: ServerResponse) =>
  sendProblem(response, 412, "CHANGED_SINCE", "Changed since that version");

function sendChanged(response: ServerResponse, item: Item, body: object) {
  if (behaviour.items === "loseAnswer") return sendProxyError(response);
  response.setHeader("ETag", `"${item.version}"`);
  sendJson(response, 200, body);
}

function changeItem(
  response: ServerResponse,
  id: string,
  version: number,
  body: string,
) {
  const item = data.items.find((one) => one.id === id);
  if (!item) return notFound(response);
  const sent = JSON.parse(body) as Schemas["ItemChange"];

  const times = ["timezone", "startLocal", "endLocal"] as const;
  const missing = times.filter((field) => sent[field] === undefined);
  if (missing.length > 0 && missing.length < times.length) {
    return sendInvalid(
      response,
      missing.map((field) => ({
        field,
        code: "REQUIRED",
        message: "Required",
      })),
    );
  }

  const next: Item = { ...item };
  if (sent.title !== undefined) next.title = sent.title.normalize("NFC").trim();
  next.timezone = sent.timezone ?? item.timezone;
  next.startLocal = sent.startLocal ?? item.startLocal;
  next.endLocal = sent.endLocal ?? item.endLocal;
  if (sent.location !== undefined) next.location = tidy(sent.location);
  if (sent.description !== undefined) {
    next.description = tidy(sent.description);
  }
  if (sent.categoryId !== undefined) {
    next.categoryId = sent.categoryId;
    if (next.categoryId !== item.categoryId) {
      next.countsTowardWorkload =
        data.categories.find((one) => one.id === next.categoryId)
          ?.countsTowardWorkload ?? false;
    }
  }

  // Nothing different succeeds whatever the version, and does not raise it.
  const same = (Object.keys(next) as (keyof Item)[]).every(
    (field) => next[field] === item[field],
  );
  // Sent again from the version just before, it gets the same undo.
  if (same) {
    const again =
      version === item.version - 1
        ? offeredAgain(id, ({ after }) => after === item.version)
        : null;
    return sendChanged(response, item, { item, undo: again });
  }
  if (version !== item.version) return changedSince(response);
  const errors = itemErrors(next);
  if (errors.length > 0) return sendInvalid(response, errors);

  Object.assign(next, instants(next.startLocal, next.endLocal, next.timezone), {
    version: item.version + 1,
  });
  data.items = data.items.map((one) => (one === item ? next : one));
  const offered = keep([{ before: item, after: next.version }]);
  sendChanged(response, next, { item: next, undo: offered });
}

function deleteItem(response: ServerResponse, id: string, version: number) {
  const item = data.items.find((one) => one.id === id);
  if (!item) {
    // Deleting again from the same version gives the same answer.
    const again = offeredAgain(
      id,
      ({ before, after }) => after === null && before.version === version,
    );
    if (!again) return notFound(response);
    return sendJson(response, 200, { undo: again });
  }
  if (version !== item.version) return changedSince(response);
  data.items = data.items.filter((one) => one !== item);
  const offered = keep([{ before: item, after: null }]);
  sendChanged(response, item, { undo: offered });
}

// One item, and the undo of a change.
function editing(
  response: ServerResponse,
  session: string | undefined,
  method: string,
  path: string,
  headers: IncomingHttpHeaders,
  body: string,
) {
  if (!session || !sessions.has(session)) return sendUnauthenticated(response);
  if (path === "/api/v1/undo") {
    if (method === "POST") return undo(response, body);
    return response.writeHead(404).end();
  }

  const id = path.slice("/api/v1/items/".length);
  if (!UUID.test(id)) {
    return sendProblem(response, 400, "MALFORMED_REQUEST", "Not an id");
  }
  if (method === "GET") {
    if (behaviour.itemReads === "fails") return sendProxyError(response);
    const item = data.items.find((one) => one.id === id);
    if (!item) return notFound(response);
    response.setHeader("ETag", `"${item.version}"`);
    return sendJson(response, 200, item);
  }
  const answer = () => {
    const version = versionIn(response, headers["if-match"]);
    if (version === undefined) return;
    if (behaviour.items === "loseRequest") return sendProxyError(response);
    if (method === "PATCH") return changeItem(response, id, version, body);
    if (method === "DELETE") return deleteItem(response, id, version);
    response.writeHead(404).end();
  };
  if (behaviour.items === "hold") held.push(answer);
  else answer();
}

// Everything that overlaps the dates, in the zone asked for, worked out from
// the saved events so that a change to them shows.
function sendOccurrences(response: ServerResponse, query: URLSearchParams) {
  const from = query.get("from") ?? "";
  const to = query.get("to") ?? "";
  const zone = query.get("zone") ?? "";
  const errors: Schemas["FieldError"][] = [];
  for (const [field, date] of [
    ["from", from],
    ["to", to],
  ] as const) {
    if (!isReading(`${date}T00:00`)) {
      errors.push({ field, code: "INVALID_FORMAT", message: "Not a date" });
    }
  }
  // A "+" that was not percent-encoded has arrived as a space.
  if (!isZone(zone)) {
    errors.push({
      field: "zone",
      code: "INVALID_FORMAT",
      message: "Not a zone",
    });
  }
  const days = (Date.parse(to) - Date.parse(from)) / (24 * HOUR);
  if (errors.length === 0 && !(days >= 1 && days <= 62)) {
    errors.push({ field: "to", code: "OUT_OF_RANGE", message: "1 to 62 days" });
  }
  if (errors.length > 0) return sendInvalid(response, errors);
  if (behaviour.occurrences === "tooMany") {
    return sendProblem(response, 422, "TOO_MANY_RESULTS", "Too many");
  }

  // Midnight, or where the clocks skip it, the hour after.
  const midnight = (date: string) =>
    instantOf(`${date}T00:00`, zone) ?? instantOf(`${date}T01:00`, zone)!;
  const found = data.items
    .map((item) => ({
      item,
      start: instantOf(item.startLocal, item.timezone)!,
      end: instantOf(item.endLocal, item.timezone)!,
    }))
    .filter(({ start, end }) => start < midnight(to) && end > midnight(from))
    .sort(
      (a, b) =>
        a.start - b.start ||
        a.end - b.end ||
        a.item.title.toLowerCase().localeCompare(b.item.title.toLowerCase()),
    );
  const occurrences: Schemas["Occurrence"][] = found.map(
    ({ item, start, end }) => ({
      itemId: item.id,
      occurrenceKey: "once",
      type: "EVENT",
      title: item.title,
      categoryId: item.categoryId,
      allDay: false,
      startDate: null,
      endDate: null,
      startAt: written(start, zone),
      endAt: written(end, zone),
      timezone: item.timezone,
      startLocal: item.startLocal,
      endLocal: item.endLocal,
      location: item.location,
      version: item.version,
    }),
  );
  sendJson(response, 200, occurrences);
}

function occurrences(
  response: ServerResponse,
  session: string | undefined,
  query: URLSearchParams,
) {
  if (!session || !sessions.has(session)) return sendUnauthenticated(response);
  const answer = () =>
    behaviour.occurrences === "fails"
      ? sendProxyError(response)
      : sendOccurrences(response, query);
  if (behaviour.occurrences === "hold") held.push(answer);
  else answer();
}

createServer((request, response) => {
  const method = request.method ?? "";
  const path = request.url ?? "";
  const chunks: Buffer[] = [];

  request.on("data", (chunk: Buffer) => chunks.push(chunk));
  request.on("end", () => {
    const body = Buffer.concat(chunks).toString();

    // Controls for the tests. The web app forwards only /api/*.
    if (path.startsWith("/__stub/")) {
      if (path === "/__stub/requests") {
        response.writeHead(200, { "Content-Type": "application/json" });
        return response.end(JSON.stringify(recorded));
      }
      if (path === "/__stub/data") {
        if (method === "GET") {
          response.writeHead(200, { "Content-Type": "application/json" });
          return response.end(JSON.stringify(data));
        }
        Object.assign(data, JSON.parse(body));
      } else if (path === "/__stub/behaviour") {
        Object.assign(behaviour, JSON.parse(body));
      } else if (path === "/__stub/release") {
        // A test may ask before the request it means has arrived. Wait for it,
        // unless the test has ended.
        const release = () => {
          if (response.destroyed) return;
          if (held.length === 0) return setTimeout(release, 20);
          releaseHeld();
          response.writeHead(204).end();
        };
        return release();
      } else if (path === "/__stub/end-sessions") {
        sessions.clear();
      } else if (path === "/__stub/reset") {
        releaseHeld();
        behaviour = { ...usual };
        data = startingData();
        recorded = [];
        sessions.clear();
        keys.clear();
        undos.clear();
      }
      return response.writeHead(204).end();
    }

    recorded.push({ method, path, headers: request.headers, body });

    const session = cookie(request.headers.cookie, "session");
    const token = cookie(request.headers.cookie, "csrf");

    if (method === "GET") {
      // Any GET sets the CSRF cookie, even one that answers 401.
      if (!token) response.setHeader("Set-Cookie", csrfCookie());
    } else if (!token || request.headers["x-xsrf-token"] !== token) {
      return sendProblem(response, 403, "CSRF_INVALID", "Reload and retry");
    }

    const address = new URL(path, "http://stub");
    if (method === "GET" && address.pathname === "/api/v1/occurrences") {
      return occurrences(response, session, address.searchParams);
    }

    if (/^\/api\/v1\/(preferences$|categories(\/|$))/.test(path)) {
      return settings(response, session, method, path, body);
    }

    if (/^\/api\/v1\/(items\/|undo$)/.test(path)) {
      return editing(response, session, method, path, request.headers, body);
    }

    switch (`${method} ${path}`) {
      case "POST /api/v1/items":
        return items(
          response,
          session,
          request.headers["idempotency-key"],
          body,
        );
      case "GET /api/v1/me":
        return getMe(response, session);
      case "POST /api/v1/auth/register":
        return register(response);
      case "POST /api/v1/auth/login":
        return logIn(response);
      case "POST /api/v1/auth/logout":
        return logOut(response, session);
      default:
        return response.writeHead(404).end();
    }
  });
}).listen(Number(process.env.STUB_PORT), "127.0.0.1");
