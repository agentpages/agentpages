import type { Answer } from "@agentpages/protocol";
import { httpLink, type ShellLink } from "@agentpages/shell";
import { expect, test } from "vitest";
import { failed, failing, UNKNOWN } from "./support/host.ts";
import { rateLimited } from "./support/shell.ts";

const ORIGIN = "http://localhost:4747";

const REQUEST = { url: "http://localhost:4747/p/1/secret", requestId: "the-request" };

const UNAVAILABLE: Answer = {
  kind: "failure",
  failure: {
    error: "Unavailable",
    requestId: "the-request",
    message: "The server cannot be reached. Try again.",
    retryable: true,
  },
};

interface Subject {
  link: ShellLink;
  sent: [unknown, RequestInit | undefined][];
  reached: boolean[];
}

const subject = (respond: typeof fetch, timeoutMs = 30_000): Subject => {
  const sent: Subject["sent"] = [];
  const reached: boolean[] = [];
  const recording: typeof fetch = (input, init) => {
    sent.push([input, init]);
    return respond(input, init);
  };
  const onReach = (reach: boolean): void => {
    reached.push(reach);
  };
  return { link: httpLink({ fetch: recording, origin: ORIGIN, timeoutMs, onReach }), sent, reached };
};

const answering =
  (body: unknown, status = 200): typeof fetch =>
  () =>
    Promise.resolve(Response.json(body, { status }));

const DONE: Answer = { kind: "result", result: { some: "thing" } };

const A_SIGNAL: unknown = expect.any(AbortSignal);

const posting = (body: object): unknown => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
  signal: A_SIGNAL,
});

const silent: typeof fetch = (_, init) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => {
      reject(new Error("aborted"));
    });
  });

test("each function of the link posts its request as JSON to the route of its name", async () => {
  const { link, sent } = subject(answering(DONE));
  const host = { operation: "pages_heads", input: {}, requestId: "1" };
  const view = { method: "m", params: {}, url: "u", requestId: "2" };
  await link.host(host);
  await link.view(view);
  await link.open(REQUEST);
  expect(sent).toStrictEqual([
    [`${ORIGIN}/host`, posting(host)],
    [`${ORIGIN}/view`, posting(view)],
    [`${ORIGIN}/open`, posting(REQUEST)],
  ]);
});

test.each([DONE, failed("Forbidden"), rateLimited(50), UNKNOWN])("the link returns the answer %j, which reached the Store", async (answer) => {
  const { link, reached } = subject(answering(answer));
  expect(await link.open(REQUEST)).toStrictEqual(answer);
  expect(reached).toStrictEqual([true]);
});

test("an Unavailable of the Store itself is returned, and did not reach it", async () => {
  const { link, reached } = subject(answering(failed("Unavailable")));
  expect(await link.open(REQUEST)).toStrictEqual(failed("Unavailable"));
  expect(reached).toStrictEqual([false]);
});

test.each<[string, typeof fetch]>([
  ["a network error", () => Promise.reject(new TypeError("Failed to fetch"))],
  ["a status other than 200", answering(DONE, 201)],
  ["a body that is not JSON", () => Promise.resolve(new Response("<html>"))],
  ["a body that is null", answering(null)],
  ["a result without a result", answering({ kind: "result" })],
  ["a failure that breaks the spec", answering({ kind: "failure", failure: { ...failing("Conflict"), retryable: true } })],
  ["a method that is unknown under another code", answering({ kind: "unknown-method", code: -32_600 })],
  ["an answer of no kind", answering({ kind: "other", result: {} })],
])("%s is Unavailable under the id of the request", async (_, respond) => {
  const { link, reached } = subject(respond);
  expect(await link.open(REQUEST)).toStrictEqual(UNAVAILABLE);
  expect(reached).toStrictEqual([false]);
});

test("a server that answers too late is Unavailable", async () => {
  const { link, reached } = subject(silent, 1);
  expect(await link.view({ method: "m", params: {}, url: "u", requestId: "the-request" })).toStrictEqual(UNAVAILABLE);
  expect(reached).toStrictEqual([false]);
});
