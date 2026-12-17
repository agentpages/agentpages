import { type JsonRpcMessage, TIMESTAMP_PATTERN, TOOL_SCHEMAS, UI_TEARDOWN } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { get, opened, ORIGIN, published, started } from "./support/app.ts";
import { CAPABILITY as CLIENT_CAPABILITY, connected } from "./support/client.ts";
import { DOC_TYPE } from "./support/documents.ts";
import { downloaded, PDF, readable } from "./support/downloads.ts";
import { answer, initialize, request, settle, subject } from "./support/host.ts";
import { PICTURE, rendererOf } from "./support/renderer.ts";
import { call, failureOf, HTML, op, PAGE, PUBLISHED, publishing, resultOf, uuid, world } from "./support/store.ts";

const frameIdOf = (message: JsonRpcMessage): string =>
  "result" in message && typeof message.result === "object" && message.result !== null && "frame" in message.result
    ? String(message.result.frame)
    : "";

const hasPart = (jobs: readonly object[]): boolean => Object.hasOwn(jobs[0] ?? {}, "part");

const openedChannel = async (): Promise<{
  host: Awaited<ReturnType<typeof connected>>["host"];
  listen: (receive: (message: unknown) => void) => () => void;
}> => {
  const { client, host } = await connected({ ...CLIENT_CAPABILITY, frames: {} });
  if (client.frames === undefined) throw new Error("Expected frames capability.");
  const opening = client.frames.open("https://pages.test/p/child");
  await host.answer("agentpages/frames/open", { frame: "f-1", src: "https://f.pages.test/", title: "Child", access: "link-read" });
  const result = await opening;
  if (!result.ok) throw new Error("Expected frame open to succeed.");
  const { channel } = result.value;
  return { host, listen: (receive) => channel.listen(receive) };
};

test("[ERR-3] timestamp pattern rejects leading characters before an ISO timestamp", () => {
  expect(TIMESTAMP_PATTERN.test("x2026-01-01T00:00:00.000Z")).toBe(false);
});

test("[HOST-27] client frame listener receives only matching frame notifications and stops on cancel", async () => {
  const { host, listen } = await openedChannel();
  const heard: unknown[] = [];
  const stop = listen((message) => {
    heard.push(message);
  });
  await host.send({ jsonrpc: "2.0", method: "agentpages/frames/receive", params: { frame: "f-1", message: "first" } });
  await host.send({ jsonrpc: "2.0", method: "agentpages/other", params: { frame: "f-1", message: "spoof" } });
  await host.unread();
  stop();
  await host.send({ jsonrpc: "2.0", method: "agentpages/frames/receive", params: { frame: "f-1", message: "after" } });
  await host.unread();
  expect(heard).toEqual(["first"]);
});

const hostWithFrames = async (params: Record<string, unknown>): Promise<ReturnType<typeof subject>> => {
  const host = subject({
    open: () => Promise.resolve({ src: "https://f.pages.test/", page: { version: 1, title: "Child", access: "link-read" }, access: "read" }),
  });
  await initialize(host.view);
  await host.view.send(request(1, { method: "agentpages/frames/open", params }));
  return host;
};

test("[HOST-27] host refuses invalid frame open params with requestId frame", async () => {
  const host = await hostWithFrames({});
  const reply = await host.view.next();
  expect(reply).toMatchObject({ id: 1, error: { data: { requestId: "frame" } } });
});

test("[HOST-27] host unsubscribes frame channel when closing before parent teardown finishes", async () => {
  const host = await hostWithFrames({ url: "https://pages.test/p/child" });
  const frame = frameIdOf(await host.view.next());
  const closing = host.mounted.close();
  const teardown = await host.view.next();
  expect(teardown).toMatchObject({ method: UI_TEARDOWN });
  await host.view.send({
    jsonrpc: "2.0",
    method: "agentpages/frames/send",
    params: { frame, message: { jsonrpc: "2.0", id: 9, method: "ui/open-link", params: { url: "https://after-close.example/" } } },
  });
  await settle();
  await answer(host.view, teardown);
  await closing;
  expect(host.events.filter(({ kind }) => kind === "link")).toEqual([]);
});

test("[RENDER-20] render returns NotFound when renderer reports no-block without a block parameter", async () => {
  const { renderer } = rendererOf({ kind: "no-block" });
  const target = world({ ports: { renderer } });
  await call(target, PUBLISHED);
  const rendered = await call(target, ["pages_render", { pageId: PAGE }]);
  expect(failureOf(rendered)).toMatchObject({ error: "NotFound" });
});

test("[RENDER-20] pdf download without part omits part property from render job", async () => {
  const { renderer, jobs } = rendererOf(PICTURE);
  const doc = await readable({ renderer });
  await downloaded(doc, PDF);
  expect(hasPart(jobs)).toBe(false);
});

test("[RENDER-20] rendering a missing block on a document completes without throwing", async () => {
  const { renderer, jobs } = rendererOf(PICTURE);
  const doc = await readable({ renderer });
  const rendered = await call(doc.target, ["pages_render", { pageId: PAGE, block: { id: "missing-block" } }]);
  expect(rendered.kind).toBe("result");
  expect(hasPart(jobs)).toBe(false);
});

test("[SEC-6] seeded type with multiple disallowed CSP sources joins them with comma and space", async () => {
  const bad = { ...DOC_TYPE, content: { html: HTML, csp: { resourceDomains: ["https://one.example/a", "https://two.example/b"] } } };
  await expect(started({ types: [bad] })).rejects.toThrow("https://one.example/a, https://two.example/b");
});

test("[SEC-1] top-level view CSP frame-ancestors has no trailing space", async () => {
  const server = await started();
  const url = await published(server, { access: "link-read" });
  const view = await opened(server.app, { url });
  const response = await get(server.app, [view.src]);
  expect(response.headers.get("content-security-policy")?.endsWith(`frame-ancestors ${ORIGIN}`)).toBe(true);
});

test("[STATE-21] doc_edit rewrites spaced page id embeds alongside non-markdown ops and explains missing pages", async () => {
  const doc = await readable();
  const childId = uuid(2);
  const missingId = uuid(99);
  const child = resultOf(TOOL_SCHEMAS.pages_publish.result, await call(doc.target, ["pages_publish", publishing({ page: 2, baseVersion: 0, op: 11 })]));
  const edited = await call(doc.target, [
    "doc_edit",
    {
      opId: op(12),
      pageId: PAGE,
      ops: [
        { op: "insert", at: { root: true }, side: "end", content: { markdown: `::page{id = "${childId}" }` } },
        { op: "insert", at: { root: true }, side: "end", content: { text: "plain" } },
      ],
    },
  ]);
  expect(edited.kind).toBe("result");
  const read = resultOf(TOOL_SCHEMAS.doc_read.result, await call(doc.target, ["doc_read", { pageId: PAGE, tab: "main", view: { kind: "document" } }]));
  expect(read.text).toContain(`::page{url="${child.url}"}`);
  const missing = await call(doc.target, [
    "doc_edit",
    { opId: op(13), pageId: PAGE, ops: [{ op: "insert", at: { root: true }, side: "end", content: { markdown: `::page{id="${missingId}"}` } }] },
  ]);
  expect(failureOf(missing)).toMatchObject({ error: "NotFound", code: "page_none" });
  expect(failureOf(missing)?.message).toContain(missingId);
});
