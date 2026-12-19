import type { Answer } from "@agentpages/protocol";
import { httpLink, type ShellLink } from "@agentpages/shell";
import { expect, test } from "vitest";
import { failed, failing, gate, settle, UNKNOWN } from "./support/host.ts";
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
  /** How often the link said that the viewer is signed out. */
  signedOut: () => number;
}

const subject = (respond: typeof fetch, http: { timeoutMs?: number; session?: string } = {}): Subject => {
  const sent: Subject["sent"] = [];
  const reached: boolean[] = [];
  const signedOut = { times: 0 };
  const recording: typeof fetch = (input, init) => {
    sent.push([input, init]);
    return respond(input, init);
  };
  const onReach = (reach: boolean): void => {
    reached.push(reach);
  };
  const onSignedOut = (): void => {
    signedOut.times += 1;
  };
  const link = httpLink({ fetch: recording, origin: ORIGIN, session: undefined, timeoutMs: 30_000, onReach, onSignedOut, ...http });
  return { link, sent, reached, signedOut: () => signedOut.times };
};

const answering =
  (body: unknown, status = 200): typeof fetch =>
  () =>
    Promise.resolve(Response.json(body, { status }));

const DONE: Answer = { kind: "result", result: { some: "thing" } };

const A_SIGNAL: unknown = expect.any(AbortSignal);

const posting = (body: object, headers: object = {}): unknown => ({
  method: "POST",
  credentials: "omit",
  headers: { "content-type": "application/json", ...headers },
  body: JSON.stringify(body),
  signal: A_SIGNAL,
});

const silent: typeof fetch = (_, init) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => {
      reject(new Error("aborted"));
    });
  });

test("[SHELL-12] each function of the link posts its request as JSON to the route of its name", async () => {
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

test("[SEC-3] the link of a signed-in viewer sends their session in a header, and no other credential", async () => {
  const { link, sent } = subject(answering(DONE), { session: "the-session" });
  await link.open(REQUEST);
  expect(sent).toStrictEqual([[`${ORIGIN}/open`, posting(REQUEST, { authorization: "Session the-session" })]]);
});

test.each(["host", "view", "open"] as const)("[SHELL-7] a session that %s refuses signs the viewer out, and the Store is reached", async (name) => {
  const { link, reached, signedOut } = subject(() => Promise.resolve(new Response(null, { status: 401 })));
  const answer = await link[name]({ ...REQUEST, operation: "o", input: {}, method: "m", params: {} });
  const refused = { error: "Unauthenticated", requestId: "the-request", message: "You are signed out.", retryable: false };
  expect(answer).toStrictEqual({ kind: "failure", failure: refused });
  expect([reached, signedOut()]).toStrictEqual([[true], 1]);
});

test("[SHELL-7] a viewer whom the Store asks to sign in is not signed out", async () => {
  const { link, signedOut } = subject(answering(failed("Unauthenticated")));
  expect(await link.open(REQUEST)).toStrictEqual(failed("Unauthenticated"));
  expect(signedOut()).toBe(0);
});

test.each([DONE, failed("Forbidden"), rateLimited(50), UNKNOWN])("[SHELL-12] the link returns the answer %j, which reached the Store", async (answer) => {
  const { link, reached } = subject(answering(answer));
  expect(await link.open(REQUEST)).toStrictEqual(answer);
  expect(reached).toStrictEqual([true]);
});

test("[SHELL-12] an Unavailable of the Store itself is returned, and did not reach it", async () => {
  const { link, reached } = subject(answering(failed("Unavailable")));
  expect(await link.open(REQUEST)).toStrictEqual(failed("Unavailable"));
  expect(reached).toStrictEqual([false]);
});

test.each<[string, typeof fetch]>([
  ["a network error", () => Promise.reject(new TypeError("Failed to fetch"))],
  ["a status other than 200", answering(DONE, 201)],
  ["a status that refuses the request", answering(DONE, 403)],
  ["a body that is not JSON", () => Promise.resolve(new Response("<html>"))],
  ["a body that is null", answering(null)],
  ["a result without a result", answering({ kind: "result" })],
  ["a failure that breaks the spec", answering({ kind: "failure", failure: { ...failing("Conflict"), retryable: true } })],
  ["a method that is unknown under another code", answering({ kind: "unknown-method", code: -32_600 })],
  ["an answer of no kind", answering({ kind: "other", result: {} })],
])("[SHELL-12] %s is Unavailable under the id of the request", async (_, respond) => {
  const { link, reached } = subject(respond);
  expect(await link.open(REQUEST)).toStrictEqual(UNAVAILABLE);
  expect(reached).toStrictEqual([false]);
});

/** A link to a server that answers each request when the test says so. */
const gated = (): Subject & { answers: ((answer: Answer) => void)[] } => {
  const answers: ((answer: Answer) => void)[] = [];
  const respond: typeof fetch = async () => {
    const { promise, open } = gate<Answer>();
    answers.push(open);
    return Response.json(await promise);
  };
  return { ...subject(respond), answers };
};

/** Sends three requests, and answers them in the order and with the answers of `script`. */
const threeRequests = async (script: [number, Answer][]): Promise<boolean[]> => {
  const { link, answers, reached } = gated();
  void link.open(REQUEST);
  void link.open(REQUEST);
  void link.open(REQUEST);
  await script.reduce(async (before, [number, answer]) => {
    await before;
    answers[number]?.(answer);
    await settle();
  }, Promise.resolve());
  return reached;
};

const DOWN = failed("Unavailable");

test.each<[string, [number, Answer][], boolean[]]>([
  ["a failure after a newer request succeeded says nothing", [[1, DONE], [0, DOWN]], [true]],
  ["a failure of a newer request counts", [[1, DONE], [2, DOWN]], [true, false]],
  ["a failure after a newer request failed counts", [[1, DOWN], [0, DOWN]], [false, false]],
  ["a success counts, however old its request", [[1, DOWN], [0, DONE]], [false, true]],
  ["an old success does not make a failure count", [[2, DONE], [0, DONE], [1, DOWN]], [true, true]],
])("[SHELL-5] whether the Store is reached: %s", async (...[, script, reached]) => {
  expect(await threeRequests(script)).toStrictEqual(reached);
});

test("[HOST-19] a request that the page gives up ends, and says nothing of whether the Store is reached", async () => {
  const { link, reached, sent } = subject(silent);
  const leaving = new AbortController();
  const answer = link.host({ operation: "pages_heads", input: {}, requestId: "the-request" }, leaving.signal);
  leaving.abort();
  expect(sent[0]?.[1]?.signal?.aborted).toBe(true);
  expect(await answer).toStrictEqual(UNAVAILABLE);
  expect(reached).toStrictEqual([]);
});

test("[SHELL-12] a server that answers too late is Unavailable", async () => {
  const { link, reached } = subject(silent, { timeoutMs: 1 });
  expect(await link.view({ method: "m", params: {}, url: "u", requestId: "the-request" })).toStrictEqual(UNAVAILABLE);
  expect(reached).toStrictEqual([false]);
});
