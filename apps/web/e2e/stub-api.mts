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

export type Behaviour =
  "created" | "invalidFields" | "invitationInvalid" | "unknownCode" | "hold";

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

let behaviour: Behaviour = "created";
let recorded: RecordedRequest[] = [];
let held: ServerResponse[] = [];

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
  held.forEach(sendCreated);
  held = [];
}

function register(response: ServerResponse) {
  switch (behaviour) {
    case "created":
      return sendCreated(response);
    case "hold":
      held.push(response);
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

createServer((request, response) => {
  const method = request.method ?? "";
  const path = request.url ?? "";
  const chunks: Buffer[] = [];

  request.on("data", (chunk: Buffer) => chunks.push(chunk));
  request.on("end", () => {
    const body = Buffer.concat(chunks).toString();

    // Controls for the tests. The web app forwards only /api/*.
    if (path === "/__stub/requests") {
      response.writeHead(200, { "Content-Type": "application/json" });
      return response.end(JSON.stringify(recorded));
    }
    if (path === "/__stub/behaviour" || path === "/__stub/release") {
      if (path === "/__stub/release") releaseHeld();
      else behaviour = body as Behaviour;
      return response.writeHead(204).end();
    }
    if (path === "/__stub/reset") {
      releaseHeld();
      behaviour = "created";
      recorded = [];
      return response.writeHead(204).end();
    }

    recorded.push({ method, path, headers: request.headers, body });

    if (method === "GET" && path === "/api/v1/me") {
      // Two cookies, as at login, to show that forwarding keeps both.
      response.setHeader("Set-Cookie", [
        `csrf=${randomUUID()}; Path=/; SameSite=Lax`,
        "session=stub-session; Path=/; SameSite=Lax; HttpOnly",
      ]);
      return sendProblem(
        response,
        401,
        "UNAUTHENTICATED",
        "Log in to continue",
      );
    }
    if (method === "POST" && path === "/api/v1/auth/register") {
      const token = cookie(request.headers.cookie, "csrf");
      if (!token || request.headers["x-xsrf-token"] !== token) {
        return sendProblem(response, 403, "CSRF_INVALID", "Reload and retry");
      }
      return register(response);
    }
    response.writeHead(404).end();
  });
}).listen(Number(process.env.STUB_PORT), "127.0.0.1");
