import { mountShell } from "@agentpages/shell";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { CAPABILITY, failed, heads, settle, SHOWN } from "../support/host.ts";
import { isObject } from "../support/json.ts";
import { PRESENCE } from "../support/presence.ts";
import { opened, openedResult, result, SRC } from "../support/shell.ts";
import { A_UUID, ADDRESS, button, deploy, discard, find, FRAME_ORIGIN, frameView, mounted, mountedAnonymously, pass, permitting, prepare, textOf, viewIn } from "../support/shell-dom.ts";
import { inTurn } from "../support/store.ts";

beforeEach(prepare);

afterEach(discard);

test("[SHELL-1] the shell has one header, one main part, one named aside and one status", async () => {
  await mounted();
  expect([...document.body.children].map(({ tagName }) => tagName)).toStrictEqual(["HEADER", "MAIN", "ASIDE"]);
  expect(find("aside").getAttribute("aria-label")).toBe("Comments");
  expect([textOf("aside h2"), textOf("main > [data-notice]")]).toStrictEqual(["Comments", "Reload"]);
  expect(document.querySelectorAll("[role=status]")).toHaveLength(1);
});

test("[SHELL-11] nothing in the shell has a style of its own, which its policy would refuse", async () => {
  await mounted();
  expect(document.querySelectorAll("[style], style")).toHaveLength(0);
});

test("[SHELL-1] the shell opens the page at the address of the document, without its query", async () => {
  const { asked } = await mounted();
  expect(asked[0]).toStrictEqual({ address: `${location.origin}/open`, body: { url: ADDRESS, requestId: A_UUID } });
});

test("[HOST-22] a tab is one view to its Store, over every version of the page", async () => {
  deploy({ capability: { ...CAPABILITY, presence: PRESENCE } });
  const server = await mounted({ heads: heads({ version: SHOWN + 1 }) });
  server.open = opened({ version: SHOWN + 1 });
  server.heads = heads({ version: SHOWN + 2 });
  await pass(0);
  await pass();
  const views = server.asked.map(({ body }) => Object.assign({ here: undefined }, body.input).here).filter(isObject);

  expect(views.length).toBeGreaterThan(1);
  expect(new Set(views.map((view) => JSON.stringify(view))).size).toBe(1);
  expect(views[0]).toStrictEqual({ viewId: A_UUID });
});

test("[SHELL-1] the shell shows the title of the page, its access and its frame", async () => {
  await mounted();
  expect([textOf("h1"), document.title, textOf("header p")]).toStrictEqual(["A plan", "A plan", "Anyone with the link can edit"]);
  const attributes = [...find("main iframe").attributes].map(({ name, value }) => [name, value]);
  expect(Object.fromEntries(attributes)).toStrictEqual({
    title: "A plan",
    src: SRC,
    sandbox: "allow-scripts allow-same-origin",
    referrerpolicy: "no-referrer",
  });
});

test.each([["private", "Private"], ["link-read", "Anyone with the link can view"]] as const)("[SHELL-1] the access %s reads %s", async (access, words) => {
  await mounted({ open: opened({ access }) });
  expect(textOf("header p")).toBe(words);
});

test("[SHELL-11] the title of a page is text, whatever it holds", async () => {
  await mounted({ open: opened({ title: "<img src=x>" }) });
  expect(textOf("h1")).toBe("<img src=x>");
  expect(document.querySelectorAll("img")).toHaveLength(0);
});

test("[SHELL-2] a frame is allowed the features its version asks for, at its own origin, and no other", async () => {
  await mounted({ open: permitting({ camera: {}, microphone: {}, geolocation: {}, clipboardWrite: {}, "display-capture": {} }) });
  const features = ["camera", "microphone", "geolocation", "clipboard-write"];
  expect(find("iframe").getAttribute("allow")).toBe(features.map((feature) => `${feature} ${FRAME_ORIGIN}`).join("; "));
});

test("[SHELL-2] a frame is not allowed what its version refuses", async () => {
  await mounted({ open: permitting({ camera: false, microphone: null, geolocation: {} }) });
  expect(find("iframe").getAttribute("allow")).toBe(`geolocation ${FRAME_ORIGIN}`);
});

/** Where the focus is when the shell lets the frame go to the view, each time the document in the frame has loaded. */
const lettingIn = (): { load: () => void; letIn: [unknown, unknown, Element | null][] } => {
  const frame = find("iframe");
  const letIn: [unknown, unknown, Element | null][] = [];
  vi.spyOn(viewIn(), "postMessage").mockImplementation((message: unknown, origin?: unknown) => {
    letIn.push([message, origin, document.activeElement]);
  });
  return { load: () => { frame.dispatchEvent(new Event("load")); }, letIn };
};

test("[HOST-28] a frame has the focus before it goes to the view, which it does once", async () => {
  await mounted();
  const { load, letIn } = lettingIn();
  const before = document.activeElement;
  load();
  load();
  expect([before, letIn]).toStrictEqual([document.body, [["open", FRAME_ORIGIN, find("iframe")]]]);
});

test("[HOST-28] a frame leaves the focus where the viewer has it", async () => {
  await mounted();
  const { load, letIn } = lettingIn();
  button("Comments").focus();
  load();
  expect(letIn).toStrictEqual([["open", FRAME_ORIGIN, button("Comments")]]);
});

test("[SEC-2] [EXT-10] the view in the frame is served, with the capability of the deployment and the access of the viewer", async () => {
  await mounted({ open: result({ ...openedResult(), viewerAccess: "read" }) });
  const { say, posted } = frameView();
  const params = { appInfo: { name: "page", version: "1" }, appCapabilities: {}, protocolVersion: "2026-01-26" };
  say({ jsonrpc: "2.0", id: 1, method: "ui/initialize", params });
  await settle();
  expect(posted.map(([, origin]) => origin)).toStrictEqual([FRAME_ORIGIN]);
  expect(JSON.stringify(posted)).toContain(`${JSON.stringify(CAPABILITY.limits)},"access":"read"`);
});

test("[HOST-8] the shell follows the version it shows, by the link of the viewer", async () => {
  const server = await mounted();
  expect(server.asked).toContainEqual({ address: `${location.origin}/host`, body: { operation: "pages_heads", input: { url: ADDRESS }, requestId: A_UUID } });
  const first = find("iframe");
  await pass();
  expect(find("iframe")).toBe(first);
  server.heads = heads({ version: SHOWN + 1 });
  server.open = opened({ version: SHOWN + 1, title: "Newer" });
  await pass();
  expect(document.querySelectorAll("iframe")).toHaveLength(1);
  expect(find("iframe").title).toBe("Newer");
});

test("[REL-17] the frame of an old version stays until its view has answered that it may go", async () => {
  const server = await mounted();
  const { say, posted } = frameView();
  const first = find("iframe");
  say({ jsonrpc: "2.0", method: "ui/notifications/initialized" });
  server.heads = heads({ version: SHOWN + 1 });
  server.open = opened({ version: SHOWN + 1 });
  await pass();
  const asked = posted.map(([message]) => message).filter(isObject);
  expect(find("iframe")).toBe(first);
  say({ jsonrpc: "2.0", id: asked.find(({ method }) => method === "ui/resource-teardown")?.id, result: {} });
  await settle();
  expect(find("iframe")).not.toBe(first);
});

test("[REL-17] a frame that is taken away is served no more", async () => {
  const server = await mounted();
  button("Reload").click();
  await settle();
  const before = server.asked.length;
  await pass();
  expect(server.asked.slice(before).map(({ body }) => body.operation)).toStrictEqual(["pages_heads"]);
});

test.each([
  [mounted, "Forbidden", "This page is private."],
  [mountedAnonymously, "Forbidden", "This page is private. Open the sign-in link that agentpages printed, then reload."],
  [mounted, "NotFound", "There is no page at this address."],
] as const)("[SHELL-4] a viewer who %o and gets %s reads: %s", async (...[mountFor, error, words]) => {
  await mountFor({ open: failed(error) });
  expect(textOf("[role=status]")).toBe(words);
  expect([textOf("h1"), document.title, textOf("header p")]).toStrictEqual(["agentpages", "agentpages", ""]);
  expect([button("Reload").hidden, button("Comments").hidden, find("aside").hidden]).toStrictEqual([true, true, true]);
  expect(button("Comments").getAttribute("aria-expanded")).toBe("false");
});

test("[SHELL-4] an open page has no notice, and one that was removed says so", async () => {
  const server = await mounted();
  expect([textOf("[role=status]"), find("main > div").dataset.notice]).toStrictEqual(["", "none"]);
  server.heads = failed("NotFound");
  await pass();
  expect([textOf("[role=status]"), find("main > div").dataset.notice]).toStrictEqual(["This page was removed.", "removed"]);
  expect(document.querySelector("iframe")).toBeNull();
});

test("[SHELL-4] a page that failed to open offers a reload, which opens it", async () => {
  const server = await mounted({ open: failed("Internal") });
  expect([textOf("[role=status]"), button("Reload").hidden]).toStrictEqual(["This page could not be opened.", false]);
  server.open = opened();
  button("Reload").click();
  expect(textOf("[role=status]")).toBe("Opening…");
  await settle();
  expect([textOf("[role=status]"), button("Reload").hidden]).toStrictEqual(["", true]);
});

test("[REL-23] a view that stopped responding is told, with a reload that shows it in a new frame", async () => {
  await mounted();
  frameView().say({ jsonrpc: "2.0", method: "ui/notifications/initialized" });
  await pass(CAPABILITY.limits.requestTimeoutMs);
  expect([textOf("[role=status]"), button("Reload").hidden]).toStrictEqual(["This page stopped responding.", false]);
  const first = find("iframe");
  button("Reload").click();
  await settle();
  expect(find("iframe")).not.toBe(first);
});

test("[SHELL-5] a server that cannot be reached is reconnecting, and the page opens a second after it can", async () => {
  const server = await mounted({ open: failed("Unavailable") });
  expect(textOf("[role=status]")).toBe("Reconnecting…");
  server.open = opened();
  await pass(999);
  expect(textOf("[role=status]")).toBe("Reconnecting…");
  await pass(1);
  expect([textOf("[role=status]"), textOf("h1")]).toStrictEqual(["", "A plan"]);
});

test("[HOST-10] a page that is open is reconnecting while the server cannot be reached, which is asked less and less often", async () => {
  vi.spyOn(Math, "random").mockReturnValue(0.5);
  const server = await mounted();
  server.heads = failed("Unavailable");
  const asked: [number, string | null][] = [];
  await inTurn([1000, 999, 1, 1000, 1000, 1000, 1000, 1000], async (ms) => {
    await pass(ms);
    asked.push([server.asked.filter(({ body }) => body.operation === "pages_heads").length, textOf("[role=status]")]);
  });
  expect(asked).toStrictEqual([2, 2, 3, 4, 5, 6, 6, 7].map((times) => [times, "Reconnecting…"]));
  server.heads = heads();
  await pass(4000);
  expect([textOf("[role=status]"), document.querySelectorAll("iframe").length]).toStrictEqual(["", 1]);
});

test("[SHELL-4] a notice is written once, so that it is read out once", async () => {
  await mounted({ open: failed("Internal") });
  const written = find("[role=status]").firstChild;
  button("Comments").click();
  expect(find("[role=status]").firstChild).toBe(written);
});

test("[SHELL-12] a request may take as long as the Store says", () => {
  const timeout = vi.spyOn(AbortSignal, "timeout");
  vi.stubGlobal("fetch", () => new Promise(() => {}));
  mountShell(document);
  expect(timeout).toHaveBeenCalledWith(CAPABILITY.limits.requestTimeoutMs);
});

test.each([null, {}, { capability: {} }])("[SHELL-12] a document whose deployment is %j is refused", (deployment) => {
  deploy(deployment);
  expect(() => {
    mountShell(document);
  }).toThrow("The element `deployment` holds no capability.");
});

test("[SHELL-12] a document without a deployment is refused", () => {
  document.head.replaceChildren();
  expect(() => {
    mountShell(document);
  }).toThrow("The element `deployment` holds no capability.");
});
