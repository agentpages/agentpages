import { CapabilitySchema, EXTENSION_ID, TOOL_SCHEMAS } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { agentOf, ALICE, get, opened, ORIGIN, post, published, type Revision, signIn, started } from "./support/app.ts";
import { isObject } from "./support/json.ts";
import { jsonExamples } from "./support/spec.ts";
import { HTML, PAGE, publishing, resultOf } from "./support/store.ts";

const REVISIONS: Revision[] = ["2025-11-25", "2026-07-28"];

const example = jsonExamples.find(isObject)?.[EXTENSION_ID];

/** The capability the spec shows, without what this Store cannot do yet. */
const { render: _render, ...CAPABILITY } = resultOf(CapabilitySchema, { kind: "result", result: example });

const { maxRequestBytes } = CAPABILITY.limits;

test.each(REVISIONS)("[EXT-1] [ACCESS-3] an agent of MCP %s publishes a page, and its person opens it in a browser", async (revision) => {
  const server = await started();
  const agent = await agentOf(server, revision);
  const answer = await agent.callTool({ name: "pages_publish", arguments: publishing({ page: 1, baseVersion: 0, op: 1 }) });
  const { url } = resultOf(TOOL_SCHEMAS.pages_publish.result, { kind: "result", result: answer.structuredContent });
  const view = await opened(server.app, { url, cookie: await signIn(server) });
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
])("a request to /mcp with %s as its proof is refused with 401", async (_, authorization) => {
  const { app } = await started();
  const response = await post(app, { path: "/mcp", body: LIST, headers: { ...AUTHORIZED, authorization } });

  expect(response.status).toBe(401);
  expect(response.headers.get("www-authenticate")).toBe("Bearer");
  await expect(response.text()).resolves.toBe("");
});

test("[SEC-3] the cookie of a viewer is no proof to /mcp", async () => {
  const server = await started();
  const cookie = await signIn(server);
  const responses = [
    await post(server.app, { path: "/mcp", body: LIST, headers: { ...AUTHORIZED, authorization: "", cookie } }),
    await post(server.app, { path: "/mcp", body: LIST, headers: { ...AUTHORIZED, authorization: `Bearer ${cookie.replace("agentpages=", "")}` } }),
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

test("a bearer scheme is read in any case", async () => {
  const { app } = await started();
  const response = await post(app, { path: "/mcp", body: LIST, headers: { ...AUTHORIZED, authorization: `bearer ${ALICE.token}` } });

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

const JSON_BODY = new TextEncoder().encode(JSON.stringify(LIST));

const large = (path: string, bytes: number): Request => {
  const padding = megabytes(bytes - JSON_BODY.length);
  const body = new ReadableStream<Uint8Array>({
    start: async (controller) => {
      controller.enqueue(JSON_BODY);
      await padding.pipeTo(
        new WritableStream({
          write: (chunk) => {
            controller.enqueue(chunk);
          },
        }),
      );
      controller.close();
    },
  });
  const init = { method: "POST", body, duplex: "half", headers: { ...AUTHORIZED, origin: ORIGIN, "content-type": "application/json" } };
  return new Request(`${ORIGIN}${path}`, init);
};

test.each([
  ["/mcp", 200],
  ["/host", 400],
  ["/signin", 400],
])("[STORE-6] a body of more than maxRequestBytes to %s answers 413, whatever length it claims, and reaches no Store", async (path, status) => {
  const { app, logs } = await started();
  const responses = [await app.fetch(large(path, maxRequestBytes)), await app.fetch(large(path, maxRequestBytes + 1))];

  expect(responses.map((response) => response.status)).toStrictEqual([status, 413]);
  expect(logs.filter((record) => JSON.stringify(record).includes("requestId"))).toStrictEqual([]);
});

test("[STORE-6] a html of maxHtmlBytes is within maxRequestBytes", async () => {
  const server = await started();
  const url = await published(server, { content: { html: "x".repeat(CAPABILITY.limits.maxHtmlBytes) } });

  expect(url).toContain(PAGE);
});
