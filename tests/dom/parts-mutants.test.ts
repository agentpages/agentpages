import type { CallResult, ClientPorts, Files } from "@agentpages/client";
import { type Commit, type FileInfo, UI_INITIALIZE } from "@agentpages/protocol";
import { expect, test, vi } from "vitest";
import { createPictures, isArrow, make, makeNamed, makeSvg, Nudge, nudgeOf, openView, refusalOf, Status, type StepFault } from "@agentpages/parts";
import { manualTimers, portPair } from "../support/bridge.ts";
import { bench, CAPABILITY, initialized } from "../support/client.ts";
import { addressed, showPictures } from "../support/pictures.ts";
import { seeded } from "../support/random.ts";

const key = (init: Partial<Parameters<typeof nudgeOf>[0]>): Parameters<typeof nudgeOf>[0] => ({
  key: "",
  code: "",
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  ...init,
});

const fileResult = (mimeType: string, bytes: number[]): Promise<CallResult<{ file: FileInfo; bytes: Uint8Array }>> =>
  Promise.resolve({
    ok: true,
    value: {
      file: { id: "f1", name: "pic.png", mimeType, size: bytes.length, createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z", updatedBy: { kind: "anonymous" } },
      bytes: new Uint8Array(bytes),
    },
  });

const fakeFiles = (get: Files["get"]): Files => ({
  get,
  put: () => Promise.resolve({ ok: false, fault: { kind: "closed" } }),
  list: () => Promise.resolve({ ok: false, fault: { kind: "closed" } }),
  delete: () => Promise.resolve({ ok: false, fault: { kind: "closed" } }),
  export: () => Promise.resolve({ ok: false, fault: { kind: "closed" } }),
  download: () => Promise.resolve({ ok: false, fault: { kind: "closed" } }),
  import: () => Promise.resolve({ ok: false, fault: { kind: "closed" } }),
});

const spyCanvas = (): {
  drawCalls: unknown[][];
  contextKinds: string[];
  sizes: [number, number][];
} => {
  const drawCalls: unknown[][] = [];
  const contextKinds: string[] = [];
  const sizes: [number, number][] = [];
  Object.assign(HTMLCanvasElement.prototype, {
    getContext(this: HTMLCanvasElement, kind: string) {
      sizes.push([this.width, this.height]);
      contextKinds.push(kind);
      return { drawImage: (...args: unknown[]) => { drawCalls.push(args); } };
    },
    toDataURL: () => `data:cropped-${String(drawCalls.length)}`,
  });
  return { drawCalls, contextKinds, sizes };
};

test("[WHITEBOARD-3] DOM helpers create HTML, custom, and SVG elements while skipping undefined attributes", () => {
  const box = make("div", { attributes: { id: "box", title: undefined, "data-n": 2 }, children: ["hi"] });
  const custom = makeNamed("x-card", { attributes: { role: "note" }, children: [box] });
  const icon = makeSvg("svg", { attributes: { viewBox: "0 0 10 10" } });

  expect([box.getAttribute("id"), box.hasAttribute("title"), box.dataset.n, box.textContent]).toStrictEqual(["box", false, "2", "hi"]);
  expect([custom.tagName.toLowerCase(), custom.getAttribute("role"), custom.firstElementChild]).toStrictEqual(["x-card", "note", box]);
  expect([icon.namespaceURI, icon.getAttribute("viewBox")]).toStrictEqual(["http://www.w3.org/2000/svg", "0 0 10 10"]);
});

test("[PKG-6] openView shows an alert when connect rejects and calls show when connected", async () => {
  const [view] = portPair();
  const timers = manualTimers();
  const ports: ClientPorts = { port: view, timers, random: seeded(1), clock: { now: () => 0 }, opId: () => "op-1", report: () => {} };
  const root = document.createElement("div");
  const show = vi.fn<() => void>();

  const opening = openView(root, { ports, closed: "Gone", show });
  timers.advance(60_000);
  await opening;

  expect(show).not.toHaveBeenCalled();
  expect(root.querySelector("[role='alert']")?.textContent).toBe("Gone");

  const live = bench();
  const rootOk = document.createElement("div");
  const shown = vi.fn<() => void>();
  const openingOk = openView(rootOk, { ports: live.ports, closed: "Gone", show: shown });
  await live.host.answer(UI_INITIALIZE, initialized(CAPABILITY));
  await openingOk;

  expect(shown).toHaveBeenCalledTimes(1);
  expect(rootOk.querySelector("[role='alert']")).toBeNull();
});

test("[DOC-56] Status reports loading, saving, faults, and final refusals accurately", () => {
  const timers = manualTimers();
  const status = new Status(timers);
  const closed = vi.fn<() => void>();
  const shown = vi.fn<(now: string) => void>();
  const page = status.following<string>({ show: shown, closed });

  expect([status.element.className, status.element.getAttribute("role"), status.element.textContent]).toStrictEqual(["status", "status", ""]);
  page.current(false);
  expect(status.element.textContent).toBe("Offline");
  page.current(true);
  expect(status.element.textContent).toBe("");

  timers.advance(2000);
  expect(status.element.textContent).toBe("Loading…");
  page.show("v1");
  expect([shown.mock.calls, status.element.textContent]).toStrictEqual([[["v1"]], ""]);

  status.unsent(1, true);
  expect(status.element.textContent).toBe("");
  timers.advance(1000);
  status.unsent(1, true);
  timers.advance(1000);
  expect(status.element.textContent).toBe("");
  timers.advance(1000);
  expect(status.element.textContent).toBe("Saving…");

  status.unsent(0, true);
  timers.advance(2000);
  expect(status.element.textContent).toBe("");
});

test("[DOC-56] Status reports offline states, faults, and final refusals accurately", () => {
  const status = new Status(manualTimers());
  const closed = vi.fn<() => void>();
  const page = status.following<string>({ show: () => {}, closed });

  status.unsent(0, false);
  expect(status.element.textContent).toBe("Offline");
  status.unsent(1, false);
  expect(status.element.textContent).toBe("Offline, will save when reconnected");
  status.unsent(0, true);

  status.tell("Nope");
  expect(status.element.textContent).toBe("Nope");
  status.unsent(0, true);
  expect(status.element.textContent).toBe("Nope");
  status.unsent(1, true);
  expect(status.element.textContent).toBe("");

  page.refused({ kind: "not-sent" });
  expect([closed.mock.calls.length, status.element.textContent]).toStrictEqual([0, "Your last change could not be saved."]);

  page.refused({ kind: "failure", failure: { error: "Unauthenticated", message: "no", requestId: "r1", retryable: false } });
  expect([closed.mock.calls.length, status.element.textContent]).toStrictEqual([1, "Read only. Your last changes are not saved."]);
});

test("[PKG-7] refusalOf ignores ok, not-sent, and closed outcomes and returns real faults", () => {
  const ok: CallResult<Commit> = { ok: true, value: { seq: 1, opId: "o1", by: { kind: "anonymous" }, at: "2026-01-01T00:00:00Z", changes: [] } };
  const conflict: StepFault = { kind: "failure", failure: { error: "Conflict", message: "m", requestId: "r2", retryable: false } };
  const timedOut: StepFault = { kind: "timeout" };

  expect(refusalOf(ok)).toBeUndefined();
  expect(refusalOf({ ok: false, fault: { kind: "not-sent" } })).toBeUndefined();
  expect(refusalOf({ ok: false, fault: { kind: "closed" } })).toBeUndefined();
  expect(refusalOf({ ok: false, fault: conflict })).toStrictEqual(conflict);
  expect(refusalOf({ ok: false, fault: timedOut })).toStrictEqual(timedOut);
});

test("[WHITEBOARD-7] isArrow and nudgeOf map arrow keys and modifiers to pixel steps", () => {
  expect([isArrow({ key: "ArrowLeft" }), isArrow({ key: "ArrowRight" }), isArrow({ key: "ArrowUp" }), isArrow({ key: "ArrowDown" }), isArrow({ key: "a" })]).toStrictEqual([
    true,
    true,
    true,
    true,
    false,
  ]);
  expect([
    nudgeOf(key({ key: "ArrowLeft" })),
    nudgeOf(key({ key: "ArrowRight" })),
    nudgeOf(key({ key: "ArrowUp" })),
    nudgeOf(key({ key: "ArrowDown" })),
    nudgeOf(key({ key: "ArrowLeft", shiftKey: true })),
    nudgeOf(key({ key: "ArrowDown", shiftKey: true })),
  ]).toStrictEqual([
    { x: -1, y: 0 },
    { x: 1, y: 0 },
    { x: 0, y: -1 },
    { x: 0, y: 1 },
    { x: -10, y: 0 },
    { x: 0, y: 10 },
  ]);
  expect([
    nudgeOf(key({ key: "a" })),
    nudgeOf(key({ key: "ArrowLeft", ctrlKey: true })),
    nudgeOf(key({ key: "ArrowLeft", metaKey: true })),
    nudgeOf(key({ key: "ArrowLeft", altKey: true })),
  ]).toStrictEqual([undefined, undefined, undefined, undefined]);
});

test("[WHITEBOARD-7] Nudge groups consecutive arrow pushes into one gesture and drops once", () => {
  const events: unknown[] = [];
  const nudge = new Nudge({
    begin: () => { events.push("begin"); },
    move: (now) => { events.push(now); },
    drop: () => { events.push("drop"); },
  });

  nudge.let();
  nudge.push({ x: 1, y: 0 });
  expect(events).toHaveLength(2);
  nudge.push({ x: 0, y: 2 });
  nudge.let();
  nudge.let();
  nudge.push({ x: -1, y: 0 });
  nudge.let();

  expect(events).toStrictEqual([
    "begin",
    { at: { x: 1, y: 0 }, by: { x: 1, y: 0 }, shift: false, alt: true },
    { at: { x: 1, y: 2 }, by: { x: 1, y: 2 }, shift: false, alt: true },
    "drop",
    "begin",
    { at: { x: -1, y: 0 }, by: { x: -1, y: 0 }, shift: false, alt: true },
    "drop",
  ]);
});

test("[WHITEBOARD-3] createPictures caches files, retries failures, and crops onto a 2d canvas", async () => {
  showPictures();
  const canvas = spyCanvas();

  const get = vi
    .fn<Files["get"]>()
    .mockResolvedValueOnce({ ok: false, fault: { kind: "not-sent" } })
    .mockImplementationOnce(() => fileResult("image/png", [1, 2, 3]));
  const pictures = createPictures(fakeFiles(get));

  expect(await pictures.address("f1", { top: 0.125, right: 0.25, bottom: 0.25, left: 0.125 })).toBeUndefined();
  const whole = await pictures.address("f1");
  expect(whole).toBe("blob:1");
  expect(addressed.get("blob:1")?.type).toBe("image/png");
  expect(pictures.held("f1")?.name).toBe("pic.png");

  const cutUrl = await pictures.address("f1", { top: 0.125, right: 0.25, bottom: 0.25, left: 0.125 });
  const otherCut = await pictures.address("f1", { top: 0, right: 0, bottom: 0, left: 0.5 });
  expect([cutUrl, otherCut]).toStrictEqual(["data:cropped-1", "data:cropped-2"]);
  expect([canvas.contextKinds, canvas.sizes.at(-1)]).toStrictEqual([["2d", "2d"], [200, 200]]);
  expect(canvas.drawCalls[0]?.slice(1)).toStrictEqual([50, 25, 250, 125, 0, 0, 250, 125]);
  expect(get).toHaveBeenCalledTimes(2);
});

test("[WHITEBOARD-3] createPictures handles a missing 2d context without throwing", async () => {
  showPictures({ canDraw: false });
  const pictures = createPictures(fakeFiles(() => fileResult("image/png", [9])));

  expect(await pictures.address("f1", { top: 0, right: 0, bottom: 0, left: 0 })).toBe("data:cut 0");
});
