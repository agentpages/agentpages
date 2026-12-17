import { LETTERS, lettersModel } from "@agentpages/conformance";
import type { FrameOpening } from "@agentpages/host";
import { type JsonRpcMessage, TOOL_SCHEMAS, UI_OPEN_LINK, validate } from "@agentpages/protocol";
import { expect, test, vi } from "vitest";
import { docWorld } from "./support/doc-world.ts";
import { PROBED, probe, request, settle, subject } from "./support/host.ts";
import { isObject } from "./support/json.ts";
import { begun, current, JOB, pass, succeed } from "./support/render-process.ts";
import { PICTURE, rendererOf } from "./support/renderer.ts";
import { call, declaring, op, PAGE, publishing, world } from "./support/store.ts";

const EMBEDDED = "https://pages.test/p/nested-page/secret";

const OPENED: FrameOpening = {
  page: { title: "Nested", access: "link-read", version: 2 },
  access: "read",
  src: "https://nested.pages.test/frame/ticket",
};

const fieldIn = (value: unknown, path: readonly string[]): unknown =>
  path.reduce<unknown>((inner, key) => (isObject(inner) ? inner[key] : undefined), value);

const issueMessages = (input: unknown): string[] => {
  const checked = validate(TOOL_SCHEMAS.pages_render.params, input);
  return checked.ok ? [] : checked.issues.map(({ message }) => message);
};

const openFrame = async (open: (url: string) => Promise<FrameOpening>): Promise<{ host: ReturnType<typeof subject>; frame: string }> => {
  const host = subject({ open });
  await settle();
  host.events.length = 0;
  await host.view.send(request(2, { method: "agentpages/frames/open", params: { url: EMBEDDED } }));
  const frame = String(fieldIn(await host.view.next(), ["result", "frame"]));
  return { host, frame };
};

const sendToFrame = (host: ReturnType<typeof subject>, params: { frame: string; message: JsonRpcMessage }): Promise<void> =>
  host.view.send({ jsonrpc: "2.0", method: "agentpages/frames/send", params });

const outlineBlockId = (read: unknown): string => /\n@(\w+)/u.exec(String(fieldIn(read, ["text"])))?.[1] ?? "";

test("[RENDER-28] pages_render schema explains invalid crop share and block id", () => {
  const cropIssues = issueMessages({ pageId: PAGE, block: { id: "b1", crop: { x: 2, y: 0, width: 1, height: 1 } } });
  const idIssues = issueMessages({ pageId: PAGE, block: { id: "bad id!" } });

  expect(cropIssues.join(" ")).toContain("a share of the block, from 0 to 1");
  expect(idIssues.join(" ")).toContain("the id of a block, as doc_read returns it");
});

test("[RENDER-27] renderer forwards block option to its render process", async () => {
  vi.useFakeTimers();
  try {
    const { rendering } = await begun();
    await succeed(rendering);
    const block = { id: "b1", crop: { x: 0, y: 0, width: 0.5, height: 0.5 } };
    const next = rendering.renderer.render({ ...JOB, block });
    await pass();
    const child = current(rendering);
    await succeed(rendering);
    await next;

    expect(child.got).toStrictEqual([
      { address: "https://pages.test/render/page/3", settleTimeoutMs: 10_000, viewport: JOB.viewport, theme: "dark", y: 40, block },
    ]);
  } finally {
    vi.useRealTimers();
  }
});

test("[RENDER-27] pages_render resolves the document tab containing the requested block", async () => {
  const { renderer, jobs } = rendererOf(PICTURE);
  const { agent } = await docWorld({ renderer });
  await agent("doc_edit", { opId: op(10), ops: [{ op: "insert", at: { root: true }, side: "end", content: { markdown: "hello" } }] });
  const blockId = outlineBlockId(await agent("doc_read", { view: { kind: "outline" } }));
  await agent("pages_render", { block: { id: blockId } });

  expect(jobs).toMatchObject([{ block: { id: blockId }, part: "main" }]);
});

test("[RENDER-27] pages_render does not inspect body as prose on a non-document page", async () => {
  const { renderer, jobs } = rendererOf(PICTURE);
  const model = { ...lettersModel, read: () => ({ ok: true as const, value: "matched" }) };
  const target = world({ ports: { renderer, models: new Map([[LETTERS, model]]) } });
  await call(target, ["types_publish", { ...declaring("custom", 1), collections: { body: { live: LETTERS } } }]);
  await call(target, ["pages_publish", { ...publishing({ page: 1, baseVersion: 0, op: 2 }), content: { kind: "type", typeId: "custom" } }]);
  await call(target, ["pages_render", { pageId: PAGE, block: { id: "b1" } }]);

  expect(jobs).toHaveLength(1);
  expect(jobs[0]?.part).toBeUndefined();
});

test("[FRAME-4] a missing frame page is refused with NotFound message", async () => {
  const { view } = subject({ open: () => Promise.resolve({ error: "NotFound" }) });
  await view.send(request(2, { method: "agentpages/frames/open", params: { url: EMBEDDED } }));

  await expect(view.next()).resolves.toMatchObject({
    id: 2,
    error: { code: -32_050, data: { message: "This page no longer exists." } },
  });
});

test("[FRAME-3] an embedded frame forwards only link events to the outer host", async () => {
  const { host, frame } = await openFrame(() => Promise.resolve(OPENED));
  await settle();
  await sendToFrame(host, { frame, message: request(9, { method: UI_OPEN_LINK, params: { url: "https://example.com" } }) });
  await host.view.next();
  await settle();

  expect(host.events).toStrictEqual([{ kind: "link", url: "https://example.com/" }]);
});

test("[FRAME-2] unrelated notifications and unknown frame ids are ignored by frame routing", async () => {
  const { host, frame } = await openFrame(() => Promise.resolve(OPENED));
  await host.view.send({ jsonrpc: "2.0", method: "agentpages/frames/other", params: { frame, message: request(9, { method: "ping" }) } });
  await sendToFrame(host, { frame: "unknown-frame", message: request(10, { method: "ping" }) });
  await settle();

  await expect(probe(host.view)).resolves.toStrictEqual(PROBED);
});

test("[FRAME-1] closing the outer host tears down and awaits open embedded frames", async () => {
  const { host, frame } = await openFrame(() => Promise.resolve(OPENED));
  const init = { protocolVersion: "2026-01-26", appInfo: { name: "nested", version: "1" }, appCapabilities: {} };
  await sendToFrame(host, { frame, message: request(7, { method: "ui/initialize", params: init }) });
  await host.view.next();
  await sendToFrame(host, { frame, message: { jsonrpc: "2.0", method: "ui/notifications/initialized" } });
  await host.view.next();

  const state = { closed: false };
  const finish = async (): Promise<void> => {
    await host.mounted.close();
    state.closed = true;
  };
  const closing = finish();
  const teardown = await host.view.next();
  const teardownId = fieldIn(teardown, ["params", "message", "id"]);
  await settle();
  expect(state.closed).toBe(false);
  expect(teardown).toMatchObject({ method: "agentpages/frames/receive", params: { frame, message: { method: "ui/resource-teardown" } } });

  await sendToFrame(host, { frame, message: { jsonrpc: "2.0", id: String(teardownId), result: {} } });
  await closing;
  expect(state.closed).toBe(true);
});
