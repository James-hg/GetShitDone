// A stand-in for the API that answers with the examples in the contract.
// Playwright starts it beside the web app. Types are checked against the
// generated schema, so a contract change that breaks an example is noticed.
import { randomUUID } from "node:crypto";
import {
  createServer,
  type IncomingHttpHeaders,
  type ServerResponse,
} from "node:http";
import type { components } from "../src/api/schema";

type Schemas = components["schemas"];

// How each operation answers. A test changes only what it needs.
export type Behaviour = {
  register:
    "created" | "invalidFields" | "invitationInvalid" | "unknownCode" | "hold";
  login: "ok" | "badCredentials" | "tooManyAttempts" | "fails";
  me: "ok" | "fails" | "hold";
  logout: "ok" | "fails";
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
};

let behaviour = { ...usual };
let recorded: RecordedRequest[] = [];
// What to do with each held request once a test releases it.
let held: (() => void)[] = [];
// The ids of the sessions that are still good.
const sessions = new Set<string>();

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
      if (path === "/__stub/behaviour") {
        Object.assign(behaviour, JSON.parse(body));
      } else if (path === "/__stub/release") {
        releaseHeld();
      } else if (path === "/__stub/end-sessions") {
        sessions.clear();
      } else if (path === "/__stub/reset") {
        releaseHeld();
        behaviour = { ...usual };
        recorded = [];
        sessions.clear();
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

    switch (`${method} ${path}`) {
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
