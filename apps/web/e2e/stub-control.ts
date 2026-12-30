// How tests steer the stub API and read what it received.
import type { APIRequestContext } from "@playwright/test";
import { STUB_URL } from "./stub-address";
import type { Behaviour, Data, RecordedRequest } from "./stub-api.mjs";

async function control(
  request: APIRequestContext,
  action: "reset" | "release" | "end-sessions",
) {
  await request.post(`${STUB_URL}/__stub/${action}`);
}

export const resetStub = (request: APIRequestContext) =>
  control(request, "reset");

export const releaseHeld = (request: APIRequestContext) =>
  control(request, "release");

// As when sessions run out, or are ended from somewhere else.
export const endSessions = (request: APIRequestContext) =>
  control(request, "end-sessions");

export async function stubWill(
  request: APIRequestContext,
  behaviour: Partial<Behaviour>,
) {
  await request.post(`${STUB_URL}/__stub/behaviour`, { data: behaviour });
}

export async function received(request: APIRequestContext) {
  const response = await request.get(`${STUB_URL}/__stub/requests`);
  return (await response.json()) as RecordedRequest[];
}

export async function stubHas(request: APIRequestContext, data: Partial<Data>) {
  await request.post(`${STUB_URL}/__stub/data`, { data });
}

export async function stored(request: APIRequestContext) {
  const response = await request.get(`${STUB_URL}/__stub/data`);
  return (await response.json()) as Data;
}
