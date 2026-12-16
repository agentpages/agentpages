import type { Client, Files, Identity } from "@agentpages/client";
import { type ErrorName, METHOD_NOT_FOUND, toBase64, UI_TEARDOWN } from "@agentpages/protocol";
import { expect, test } from "vitest";
import {
  AT,
  AT_REST,
  bounce,
  type Connected,
  connected,
  doc,
  failed,
  FIRST_WAIT_MS,
  inTurn,
  LIST,
  CLOSED,
  rateLimited,
  rest,
  restAfterEnd,
  RETENTION_MS,
  RETRY_WAITS_MS,
  SECOND_WAIT_MS,
  starve,
  stateOf,
  TIMEOUT_MS,
  withState,
} from "./support/client.ts";
import { uuid } from "./support/store.ts";

const IDENTITY = "agentpages/identity/get";
const PUT = "agentpages/files/put";
const VIEWER = { viewer: { id: "v1", name: "Ada" } };
const FILE = { id: "logo", name: "logo.png", mimeType: "image/png", size: 3, updatedAt: AT, updatedBy: { kind: "agent" } };
const BYTES = new Uint8Array([1, 2, 3]);
const UPLOAD = { id: "logo", name: "logo.png", mimeType: "image/png", bytes: BYTES };

interface WithFeatures extends Connected {
  identity: Identity;
  files: Files;
}

const featuresOf = (client: Client): { identity: Identity; files: Files } => {
  if (client.identity === undefined || client.files === undefined) throw new Error("The client lacks a feature.");
  return { identity: client.identity, files: client.files };
};

const withFeatures = async (): Promise<WithFeatures> => {
  const made = await connected();
  return { ...made, ...featuresOf(made.client) };
};

test("[IDENT-1] identity.get asks for the viewer and gives what the host answers, without fields the spec does not know", async () => {
  const { host, identity } = await withFeatures();
  const got = identity.get();
  const request = await host.answer(IDENTITY, { viewer: { id: "v1", name: "Ada", email: "ada@example.com" } });
  const anonymous = identity.get();
  await host.answer(IDENTITY, { viewer: null });

  expect(request).toStrictEqual({ jsonrpc: "2.0", id: 2, method: IDENTITY, params: {} });
  expect(await got).toStrictEqual({ ok: true, value: VIEWER.viewer });
  expect(await anonymous).toStrictEqual({ ok: true, value: null });
});

test("[STATE-1] state.get and state.list send their params and give the document and the list", async () => {
  const { host, state } = await withState();
  const got = state.get({ scope: "page", collection: "tasks", id: "a" });
  const getting = await host.answer("agentpages/state/get", { document: doc("a", 2) });
  const missing = state.get({ scope: "viewer", collection: "tasks", id: "b" });
  await host.answer("agentpages/state/get", { document: null });
  const listed = state.list({ scope: "page", collection: "tasks", limit: 1 });
  const listing = await host.answer(LIST, { documents: [doc("a", 2)], seq: 4, nextCursor: "more" });

  expect(getting.params).toStrictEqual({ scope: "page", collection: "tasks", id: "a" });
  expect(await got).toStrictEqual({ ok: true, value: doc("a", 2) });
  expect(await missing).toStrictEqual({ ok: true, value: null });
  expect(listing.params).toStrictEqual({ scope: "page", collection: "tasks", limit: 1 });
  expect(await listed).toStrictEqual({ ok: true, value: { documents: [doc("a", 2)], seq: 4, nextCursor: "more" } });
});

test("[FILES-5] files take and give bytes, sent as base64 under an opId the client chose", async () => {
  const { host, files } = await withFeatures();
  const put = files.put(UPLOAD);
  const putting = await host.answer(PUT, { file: FILE });
  const got = files.get("logo");
  const getting = await host.answer("agentpages/files/get", { file: FILE, blob: toBase64(BYTES) });
  const listed = files.list({ limit: 2 });
  const listing = await host.answer("agentpages/files/list", { files: [FILE], nextCursor: "more" });
  const deleted = files.delete("logo");
  const deleting = await host.answer("agentpages/files/delete", {});

  expect(putting.params).toStrictEqual({ opId: uuid(1), id: "logo", name: "logo.png", mimeType: "image/png", blob: "AQID" });
  expect(await put).toStrictEqual({ ok: true, value: FILE });
  expect(getting.params).toStrictEqual({ id: "logo" });
  expect(await got).toStrictEqual({ ok: true, value: { file: FILE, bytes: BYTES } });
  expect(listing.params).toStrictEqual({ limit: 2 });
  expect(await listed).toStrictEqual({ ok: true, value: { files: [FILE], nextCursor: "more" } });
  expect(deleting.params).toStrictEqual({ opId: uuid(2), id: "logo" });
  expect(await deleted).toStrictEqual({ ok: true, value: undefined });
});

test("[FILES-18] a download gives the bytes of the file, what it is, and what it could not carry", async () => {
  const { host, files } = await withFeatures();
  const got = files.download({ format: "md", part: "t2" });
  const asked = await host.answer("agentpages/pages/download", { blob: toBase64(BYTES), mimeType: "text/markdown", losses: ["Underlines were dropped."] });

  expect(asked.params).toStrictEqual({ format: "md", part: "t2" });
  expect(await got).toStrictEqual({ ok: true, value: { bytes: BYTES, mimeType: "text/markdown", losses: ["Underlines were dropped."] } });
});

test("[REL-9] a view gives up on a request after requestTimeoutMs and sends it again; [RPC-3] the late answer is ignored", async () => {
  const made = await withFeatures();
  const { host, timers, identity } = made;
  const got = identity.get();
  const first = await host.next();
  timers.advance(TIMEOUT_MS - 1);
  const early = await host.unread();
  timers.advance(1);
  await host.unread();
  timers.advance(FIRST_WAIT_MS);
  const second = await host.next();
  await host.reply(first, { result: { viewer: null } });
  const afterLate = await stateOf(made, got);
  await host.reply(second, { result: VIEWER });

  expect(early).toStrictEqual([]);
  expect(second).toStrictEqual({ ...first, id: 3 });
  expect(afterLate).toBe("pending");
  expect(await got).toStrictEqual({ ok: true, value: VIEWER.viewer });
});

test("[REL-13] a request never answered is sent 6 times, then reported as a timeout", async () => {
  const made = await withFeatures();
  const got = made.identity.get();
  const requests = await starve(made, IDENTITY);

  expect(requests.map((request) => request.id)).toStrictEqual([2, 3, 4, 5, 6, 7]);
  expect(await got).toStrictEqual({ ok: false, fault: { kind: "timeout" } });
  expect(await rest(made)).toStrictEqual(AT_REST);
});

test("[REL-10] a retryable error is retried with the same opId under a new id", async () => {
  const { host, timers, files } = await withFeatures();
  const put = files.put(UPLOAD);
  const first = await host.refuse(PUT, failed("Unavailable"));
  await host.unread();
  timers.advance(FIRST_WAIT_MS);
  const second = await host.answer(PUT, { file: FILE });

  expect(second).toStrictEqual({ ...first, id: 3 });
  expect(await put).toStrictEqual({ ok: true, value: FILE });
});

test.each<Exclude<ErrorName, "RateLimited">>([
  "NotFound",
  "Conflict",
  "Unauthenticated",
  "Forbidden",
  "LimitExceeded",
  "ResyncRequired",
  "InvalidParams",
  "Internal",
])("[REL-10] %s is not retried: the page gets it at once", async (error) => {
  const made = await withFeatures();
  const got = made.identity.get();
  await made.host.refuse(IDENTITY, failed(error));

  expect(await got).toStrictEqual({
    ok: false,
    fault: { kind: "failure", failure: { error, requestId: "host-request", message: `${error}.`, retryable: false } },
  });
  expect(await rest(made)).toStrictEqual(AT_REST);
});

test("[REL-12] the wait before retry n is retryAfterMs plus a random share of 250 × 2ⁿ ms", async () => {
  const { host, timers, identity } = await withFeatures();
  void identity.get();
  const sentAfter: number[] = [];
  await inTurn(RETRY_WAITS_MS, async (wait) => {
    await host.refuse(IDENTITY, rateLimited(700));
    await host.unread();
    timers.advance(700 + wait - 1);
    sentAfter.push((await host.unread()).length);
    timers.advance(1);
    sentAfter.push((await host.unread()).length);
  });

  expect(sentAfter).toStrictEqual([0, 1, 0, 1, 0, 1, 0, 1, 0, 1]);
});

test("[REL-13] after 6 attempts the page gets the last error", async () => {
  const made = await withFeatures();
  const got = made.identity.get();
  await inTurn(RETRY_WAITS_MS, (wait) => bounce(made, [IDENTITY, wait]));
  await made.host.refuse(IDENTITY, rateLimited(700));

  expect(await got).toStrictEqual({
    ok: false,
    fault: {
      kind: "failure",
      failure: { error: "RateLimited", requestId: "host-request", message: "Slow down.", retryable: true, retryAfterMs: 700 },
    },
  });
  expect(await rest(made)).toStrictEqual(AT_REST);
});

test.each<[string, object]>([
  ["a result that is not the method's", { result: { viewer: { name: "Ada" } } }],
  ["an error that is not of the protocol", { error: { code: METHOD_NOT_FOUND, message: "Method not found." } }],
  ["an error with a code of the protocol and no data", { error: { code: -32_055, message: "Unavailable." } }],
])("[PKG-6] an answer with %s is malformed and is not retried", async (_what, answer) => {
  const made = await withFeatures();
  const got = made.identity.get();
  await made.host.reply(await made.host.next(), answer);

  expect(await got).toStrictEqual({ ok: false, fault: { kind: "malformed" } });
  expect(await rest(made)).toStrictEqual(AT_REST);
});

test("[REL-5] an opId first sent opRetentionSeconds ago is still sent, and one sent longer ago is reported as expired", async () => {
  const made = await withFeatures();
  const put = made.files.put(UPLOAD);
  await made.host.next();
  made.clock.advance(RETENTION_MS);
  made.timers.advance(TIMEOUT_MS);
  await made.host.unread();
  made.timers.advance(FIRST_WAIT_MS);
  await bounce(made, [PUT, 0]);
  made.clock.advance(1);
  made.timers.advance(SECOND_WAIT_MS);

  expect(await put).toStrictEqual({ ok: false, fault: { kind: "expired" } });
  expect(await made.host.unread()).toStrictEqual([]);
});

test("[REL-5] a request without an opId does not expire", async () => {
  const made = await withFeatures();
  const got = made.identity.get();
  made.clock.advance(RETENTION_MS * 2);
  await bounce(made, [IDENTITY, FIRST_WAIT_MS]);
  await made.host.answer(IDENTITY, VIEWER);

  expect(await got).toStrictEqual({ ok: true, value: VIEWER.viewer });
});

test("[EXT-8] a request waiting to be retried when the view is torn down is reported as not sent, and its timer stops", async () => {
  const made = await withFeatures();
  const { host, identity } = made;
  const answered = identity.get();
  await host.refuse(IDENTITY, failed("Unavailable"));
  const unanswered = identity.get();
  await bounce(made, [IDENTITY, FIRST_WAIT_MS]);
  await host.answer(IDENTITY, VIEWER);
  await host.next();
  const waiting = identity.get();
  await host.refuse(IDENTITY, failed("Unavailable"));
  await host.ask(UI_TEARDOWN, { reason: "closed" });

  expect(await answered).toStrictEqual({ ok: true, value: VIEWER.viewer });
  expect(await Promise.all([unanswered, waiting])).toStrictEqual([CLOSED, CLOSED]);
  expect(await restAfterEnd(made)).toStrictEqual(AT_REST);
});
