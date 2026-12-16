import { EXTENSION_ID, type JsonRpcMessage } from "@agentpages/protocol";
import type { FrameOpening } from "@agentpages/host";
import { expect, test } from "vitest";
import { CAPABILITY, request, settle, subject } from "./support/host.ts";
import { isObject } from "./support/json.ts";

const { render: _render, ...WITHOUT_RENDER } = CAPABILITY;

const EMBEDDED = "https://pages.test/p/another-page/its-secret";

const OPENED = { page: { title: "Sales", access: "link-read", version: 2 }, access: "read", src: "https://another.pages.test/frame/ticket" } satisfies FrameOpening;

const opening = (answers: Record<string, FrameOpening>): { opened: string[]; open: (url: string) => Promise<FrameOpening> } => {
  const opened: string[] = [];
  return {
    opened,
    open: (url) => {
      opened.push(url);
      return Promise.resolve(answers[url] ?? { error: "Forbidden" });
    },
  };
};

/** What is at a path of keys in a value. */
const at = (value: unknown, ...path: string[]): unknown => path.reduce<unknown>((inner, key) => (isObject(inner) ? inner[key] : undefined), value);

const capabilityIn = (message: unknown): unknown => at(message, "result", "hostCapabilities", "experimental", EXTENSION_ID);

const frameIn = (message: JsonRpcMessage): string => String(at(message, "result", "frame"));

const INITIALIZE = { method: "ui/initialize", params: { protocolVersion: "2026-01-26" } };

test("[EXT-2] [FRAME-1] [FRAME-2] [FRAME-3] [FRAME-6] a host with frames opens a page by its link for the viewer, and serves it over what the view passes along, without frames of its own", async () => {
  const { opened, open } = opening({ [EMBEDDED]: OPENED });
  const { view, views } = subject({ open });
  await view.send(request(1, INITIALIZE));
  const advertised = capabilityIn(await view.next());
  await view.send(request(2, { method: "agentpages/frames/open", params: { url: EMBEDDED } }));
  const answered = await view.next();
  const frame = frameIn(answered);
  await view.send({ jsonrpc: "2.0", method: "agentpages/frames/send", params: { frame, message: request(7, INITIALIZE) } });
  const received = await view.next();
  await view.send({ jsonrpc: "2.0", method: "agentpages/frames/send", params: { frame, message: request(8, { method: "agentpages/state/get", params: { scope: "page", collection: "c", id: "d" } }) } });
  await view.next();
  await settle();

  expect(advertised).toMatchObject({ frames: {} });
  expect([opened, answered]).toStrictEqual([[EMBEDDED], { jsonrpc: "2.0", id: 2, result: { frame, src: OPENED.src, title: "Sales", access: "link-read" } }]);
  expect(received).toMatchObject({ method: "agentpages/frames/receive", params: { frame, message: { id: 7 } } });
  expect(capabilityIn(at(received, "params", "message"))).toStrictEqual({ ...WITHOUT_RENDER, access: "read" });
  expect(views.map(({ method, url }) => [method, url])).toStrictEqual([["agentpages/state/get", EMBEDDED]]);
});

test("[FRAME-4] a page the viewer may not open is refused as the Store refused it, and opens no frame", async () => {
  const { open } = opening({});
  const { view } = subject({ open });
  await view.send(request(2, { method: "agentpages/frames/open", params: { url: EMBEDDED } }));

  await expect(view.next()).resolves.toMatchObject({ id: 2, error: { code: -32_053, data: { message: "This page is not shared with you, or its link no longer works." } } });
});

test.each([[2048, -32_053], [2049, -32_602]])("[FRAME-7] a link of %i characters that leads nowhere is refused with %i", async (length, code) => {
  const { open } = opening({});
  const { view } = subject({ open });
  await view.send(request(2, { method: "agentpages/frames/open", params: { url: "a".repeat(length) } }));

  await expect(view.next()).resolves.toMatchObject({ id: 2, error: { code } });
});

test("[EXT-4] a host without frames answers a request for one as its Store answers an unknown method", async () => {
  const { view, views } = subject();
  await view.send(request(2, { method: "agentpages/frames/open", params: { url: EMBEDDED } }));
  await view.next();

  expect(views.map(({ method }) => method)).toStrictEqual(["agentpages/frames/open"]);
});
