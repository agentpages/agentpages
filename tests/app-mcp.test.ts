import { CapabilitySchema, EXTENSION_ID, TOOL_SCHEMAS } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { agentOf, ALICE, get, opened, ORIGIN, post, published, type Revision, sessionOf, signIn, started } from "./support/app.ts";
import { isObject } from "./support/json.ts";
import { jsonExamples } from "./support/spec.ts";
import { HTML, PAGE, publishing, resultOf } from "./support/store.ts";

const REVISIONS: Revision[] = ["2025-11-25", "2026-07-28"];

const example = jsonExamples.find(isObject)?.[EXTENSION_ID];

/** The capability the spec shows. */
const { render: _render, frames: _frames, limits, state, ...features } = resultOf(CapabilitySchema, { kind: "result", result: example });

/** The same without what this Store cannot do yet or leaves to its host, and with the interval it chose. */
const CAPABILITY = { ...features, state: { ...state, models: ["prose", "deck", "slide", "words", "board"] }, limits: { ...limits, syncIntervalMs: 5000 } };

const { maxRequestBytes } = limits;

test.each(REVISIONS)("[EXT-1] [ACCESS-3] an agent of MCP %s publishes a page, and its person opens it in a browser", async (revision) => {
  const server = await started();
  const agent = await agentOf(server, revision);
  const answer = await agent.callTool({ name: "pages_publish", arguments: publishing({ page: 1, baseVersion: 0, op: 1 }) });
  const { url } = resultOf(TOOL_SCHEMAS.pages_publish.result, { kind: "result", result: answer.structuredContent });
  const view = await opened(server.app, { url, authorization: await signIn(server) });
  const frame = await get(server.app, [view.src]);

  expect(agent.getNegotiatedProtocolVersion()).toBe(revision);
  expect(agent.getServerCapabilities()?.extensions).toStrictEqual({ [EXTENSION_ID]: CAPABILITY });
  expect(url).toMatch(/^http:\/\/localhost:4747\/p\/[0-9a-f-]{36}\/[A-Za-z0-9_-]{43}$/u);
  expect(view.page).toMatchObject({ pageId: PAGE, access: "private", url });
  await expect(frame.text()).resolves.toBe(HTML);
});

const LIST = { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} };

const ACCEPT = "application/json, text/event-stream";

const AUTHORIZED = { origin: "", accept: ACCEPT, authorization: `Bearer ${ALICE.token}` };

test.each([
  ["none", ""],
  ["a token that is not the user's", `Bearer ${ALICE.token.replace("alice", "carol")}`],
  ["the token and more", `Bearer ${ALICE.token}x`],
  ["the start of the token", `Bearer ${ALICE.token.slice(0, -1)}`],
  ["another scheme", `Basic ${ALICE.token}`],
  ["a scheme that ends the same", `Not Bearer ${ALICE.token}`],
  ["an empty token", "Bearer "],
  ["the token in capitals", `Bearer ${ALICE.token.toUpperCase()}`],
])("[CMD-8] a request to /mcp with %s as its proof is refused with 401", async (_, authorization) => {
  const { app } = await started();
  const response = await post(app, { path: "/mcp", body: LIST, headers: { ...AUTHORIZED, authorization } });

  expect(response.status).toBe(401);
  expect(response.headers.get("www-authenticate")).toBe("Bearer");
  await expect(response.text()).resolves.toBe("");
});

test("[SEC-3] the session of a viewer is no proof to /mcp", async () => {
  const server = await started();
  const session = await sessionOf(server);
  const responses = [
    await post(server.app, { path: "/mcp", body: LIST, headers: { ...AUTHORIZED, authorization: `Session ${session}` } }),
    await post(server.app, { path: "/mcp", body: LIST, headers: { ...AUTHORIZED, authorization: `Bearer ${session}` } }),
  ];

  expect(responses.map(({ status }) => status)).toStrictEqual([401, 401]);
});

test.each([
  ["", 200],
  [ORIGIN, 200],
  ["http://localhost:4748", 403],
  [`http://${PAGE}.localhost:4747`, 403],
  ["https://localhost:4747", 403],
  ["null", 403],
])("[SEC-7] /mcp for a browser on the origin '%s' answers %i, with the token", async (origin, status) => {
  const { app } = await started();
  const response = await post(app, { path: "/mcp", body: LIST, headers: { ...AUTHORIZED, origin } });

  expect(response.status).toBe(status);
});

test.each(["bearer", "BEARER", "bEaReR"])("[CMD-8] the scheme %s is one of a bearer token", async (scheme) => {
  const { app } = await started();
  const response = await post(app, { path: "/mcp", body: LIST, headers: { ...AUTHORIZED, authorization: `${scheme} ${ALICE.token}` } });

  expect(response.status).toBe(200);
});

const megabytes = (bytes: number): ReadableStream<Uint8Array> => {
  let left = bytes;
  return new ReadableStream({
    pull: (controller) => {
      const size = Math.min(left, 1_048_576);
      controller.enqueue(new Uint8Array(size).fill(32));
      left -= size;
      if (left === 0) controller.close();
    },
  });
};

/** The methods the Store was asked. */
const methodsIn = (logs: unknown[]): unknown[] => logs.filter(isObject).flatMap(({ method }) => (method === undefined ? [] : [method]));

interface Large {
  path: string;
  body: unknown;
  bytes: number;
}

/** A POST of `body`, padded to `bytes`, that claims to be short. */
const large = ({ path, body, bytes }: Large): Request => {
  const json = new TextEncoder().encode(JSON.stringify(body));
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>({
    start: (controller) => {
      controller.enqueue(json);
    },
  });
  const piped = megabytes(bytes - json.length).pipeTo(writable);
  piped.catch(String);
  const headers = { ...(path === "/mcp" ? AUTHORIZED : {}), origin: ORIGIN, "content-type": "application/json", "content-length": "1" };
  const init = { method: "POST", body: readable, duplex: "half", headers };
  return new Request(`${ORIGIN}${path}`, init);
};

const CALL = { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "pages_list", arguments: {} } };

const AT = { url: `${ORIGIN}/p/${PAGE}/secret`, requestId: "request" };

test.each([
  { path: "/mcp", body: CALL, methods: ["pages_list"], most: maxRequestBytes },
  { path: "/open", body: AT, methods: ["pages_open"], most: maxRequestBytes },
  { path: "/host", body: { operation: "pages_heads", input: AT, requestId: "request" }, methods: ["pages_heads"], most: maxRequestBytes },
  { path: "/view", body: { method: "agentpages/identity/get", params: {}, ...AT }, methods: ["agentpages/identity/get"], most: maxRequestBytes },
  { path: "/signin", body: { token: ALICE.token }, methods: [], most: 4096 },
])("[STORE-6] a body of more than $most bytes to $path answers 413, whatever length it claims, and reaches no Store", async ({ path, body, methods, most }) => {
  const { app, logs } = await started();
  const largest = await app.fetch(large({ path, body, bytes: most }));
  await largest.text();
  const reached = methodsIn(logs);
  const refused = await app.fetch(large({ path, body, bytes: most + 1 }));

  expect([largest.status, refused.status]).toStrictEqual([200, 413]);
  expect([reached, methodsIn(logs)]).toStrictEqual([methods, methods]);
});

test("[STORE-6] a html of maxHtmlBytes is within maxRequestBytes", async () => {
  const server = await started();
  const url = await published(server, { content: { html: "x".repeat(CAPABILITY.limits.maxHtmlBytes) } });

  expect(url).toContain(PAGE);
});
