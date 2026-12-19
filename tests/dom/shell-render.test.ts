import { EXTENSION_ID, MCP_APPS_VERSION, UI_INITIALIZE, UI_INITIALIZED } from "@agentpages/protocol";
import { mountRender } from "@agentpages/shell";
import { afterEach, beforeEach, expect, test } from "vitest";
import { CAPABILITY, settle } from "../support/host.ts";
import { isObject } from "../support/json.ts";
import { SRC } from "../support/shell.ts";
import { deploy, discard, find, FRAME_ORIGIN, frameView, prepare, serving, type Server } from "../support/shell-dom.ts";

beforeEach(prepare);

afterEach(discard);

const RENDERED = { capability: CAPABILITY, url: "https://pages.test/p/page/secret", version: 3, src: SRC, pass: "the.pass" };

const rendered = async (): Promise<Server & ReturnType<typeof mountRender>> => {
  deploy(RENDERED);
  const server = serving();
  const mounted = mountRender(document);
  await settle();
  return Object.assign(server, mounted);
};

test("[RENDER-19] [RENDER-21] a render is the frame of the page, as the shell makes it, with no feature allowed and nothing around it", async () => {
  await rendered();
  const attributes = [...find("body > main > iframe").attributes].map(({ name, value }) => [name, value]);

  expect(document.body.querySelectorAll("*")).toHaveLength(2);
  expect(Object.fromEntries(attributes)).toStrictEqual({ title: "Page", src: SRC, sandbox: "allow-scripts allow-same-origin", referrerpolicy: "no-referrer" });
});

test("[RENDER-20] a render asks with its pass and with no session", async () => {
  localStorage.setItem("agentpages.session", "a-session");
  const { asked, authorizations } = await rendered();

  expect(asked).toMatchObject([{ address: `${location.origin}/host`, body: { operation: "pages_heads", input: { url: RENDERED.url } } }]);
  expect(authorizations).toStrictEqual(["Render the.pass"]);
});

test("[RENDER-19] a page in a render is served as in the shell, and what it asks goes with the pass", async () => {
  const { asked, authorizations } = await rendered();
  const { say, posted } = frameView();
  say({ jsonrpc: "2.0", id: 1, method: "agentpages/identity/get", params: {} });
  await settle();

  expect(asked.at(-1)).toMatchObject({ address: `${location.origin}/view`, body: { method: "agentpages/identity/get", params: {}, url: RENDERED.url } });
  expect(authorizations).toStrictEqual(["Render the.pass", "Render the.pass"]);
  expect(posted).toMatchObject([[{ id: 1 }, FRAME_ORIGIN]]);
});

test("[RENDER-19] [EXT-10] a page in a render is told it may only read", async () => {
  await rendered();
  const { say, posted } = frameView();
  say({ jsonrpc: "2.0", id: 1, method: UI_INITIALIZE, params: { protocolVersion: MCP_APPS_VERSION, appInfo: { name: "page", version: "1" }, appCapabilities: {} } });
  await settle();

  expect(posted).toMatchObject([[{ id: 1, result: { hostCapabilities: { experimental: { [EXTENSION_ID]: { access: "read" } } } } }, FRAME_ORIGIN]]);
});

const isInspect = (message: unknown): message is Record<string, unknown> => isObject(message) && message.method === "agentpages/view/inspect";

test("[RENDER-30] a render asks the view of its page for the parts to show", async () => {
  const { inspect } = await rendered();
  const { say, posted } = frameView();
  const inspecting = inspect(["s1"]);
  say({ jsonrpc: "2.0", id: 1, method: UI_INITIALIZE, params: { protocolVersion: MCP_APPS_VERSION, appInfo: { name: "page", version: "1" }, appCapabilities: {} } });
  say({ jsonrpc: "2.0", method: UI_INITIALIZED });
  await settle();
  const asked = posted.map(([message]) => message).find(isInspect);
  say({ jsonrpc: "2.0", id: asked?.id, result: { seq: 0, parts: [], reports: [] } });

  expect(asked).toMatchObject({ params: { parts: ["s1"] } });
  expect(await inspecting).toStrictEqual({ seq: 0, parts: [], reports: [] });
});

test("[VIEW-20] a render asks the view of its page to lay it out for a file", async () => {
  const { print } = await rendered();
  const { say, posted } = frameView();
  const printing = print({ part: "s1" });
  say({ jsonrpc: "2.0", id: 1, method: UI_INITIALIZE, params: { protocolVersion: MCP_APPS_VERSION, appInfo: { name: "page", version: "1" }, appCapabilities: {} } });
  say({ jsonrpc: "2.0", method: UI_INITIALIZED });
  await settle();
  const asked = posted.map(([message]) => message).filter(isObject).find(({ method }) => method === "agentpages/view/print");
  const printout = { seq: 0, parts: [], sheets: [], sheet: { width: 1, height: 1 }, losses: [] };
  say({ jsonrpc: "2.0", id: asked?.id, result: printout });

  expect(asked).toMatchObject({ params: { part: "s1" } });
  expect(await printing).toStrictEqual(printout);
});
