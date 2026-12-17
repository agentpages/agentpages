import type { CallResult, Files, FrameChannel, Frames } from "@agentpages/client";
import { mountDocView } from "@agentpages/doc";
import { serve, type Serving } from "@agentpages/host";
import { TextSelection } from "prosemirror-state";
import { expect, onTestFinished, test, vi } from "vitest";
import { counter, LOOKING, manualTimers, portPair, ROOM, SCRIPTS_ORIGIN } from "../support/bridge.ts";
import { box, type Editor, mounted, press, reset, type } from "../support/doc-editor.ts";
import { CAPABILITY, LINK, SHOWN, VIEW_ID } from "../support/host.ts";
import { collapseSelectionTo, frameIn, htmlIn, inputIn, pressKey, setTwoParagraphs, tick } from "../support/v2-dom.ts";

const PAGE_A = "https://pages.test/p/alpha#secret";
const PAGE_B = "https://pages.test/p/beta#secret";
const REFUSED: CallResult<never> = { ok: false, fault: { kind: "timeout" } };

const mountWithFrames = (frames: Frames): Editor => {
  const editor = mounted("write", { frames });
  reset(editor);
  return editor;
};

const putNode = (editor: Editor, spec: { name: string; attrs: Record<string, unknown> }): void => {
  const { state } = editor.view;
  editor.view.dispatch(state.tr.replaceWith(0, state.doc.content.size, state.schema.node(spec.name, spec.attrs)));
};

const mountEmbed = (open: Frames["open"]): Editor => {
  const editor = mountWithFrames({ open });
  putNode(editor, { name: "embed", attrs: { id: "e1", url: PAGE_A } });
  return editor;
};

const makeChannel = (): { channel: FrameChannel; send: ReturnType<typeof vi.fn<(data: unknown) => void>>; stop: ReturnType<typeof vi.fn<() => void>>; push: (msg: unknown) => void } => {
  const listeners = new Set<(msg: unknown) => void>();
  const send = vi.fn<(data: unknown) => void>(() => {});
  const stop = vi.fn<() => void>(() => { listeners.clear(); });
  const channel: FrameChannel = { send, listen: (receive) => { listeners.add(receive); return stop; } };
  return { channel, send, stop, push: (msg) => { for (const fn of listeners) fn(msg); } };
};

const okFrame = (src: string, channel: FrameChannel): Awaited<ReturnType<Frames["open"]>> => ({ ok: true, value: { title: "Sub", access: "link-read", src, channel } });

const nope = (): Promise<CallResult<never>> => Promise.resolve(REFUSED);

const stubFiles = (put: Files["put"]): Files => ({ get: nope, put, list: nope, delete: nope, export: nope, download: nope, import: nope });

const putOk: Files["put"] = (info) =>
  Promise.resolve({ ok: true, value: { id: info.id, name: info.name, mimeType: info.mimeType, size: info.bytes.length, updatedAt: "2026-01-01T00:00:00.000Z", updatedBy: { kind: "agent" } } });

const pngFile = (name: string): File => new File([new Uint8Array([137, 80, 78, 71])], name, { type: "image/png" });

const attachFiles = (input: HTMLInputElement, files: File[]): void => { Object.defineProperty(input, "files", { value: files, configurable: true }); };

const pasteFileEvent = (name: string): Event =>
  Object.assign(new Event("paste", { bubbles: true, cancelable: true }), {
    clipboardData: { files: [pngFile(name)], getData: (kind: string) => (kind === "text/plain" ? "img" : "") },
  });

const stubShowModal = (): ReturnType<typeof vi.fn<() => void>> => {
  const showModal = vi.fn<() => void>(() => {});
  const had = Object.hasOwn(HTMLDialogElement.prototype, "showModal");
  const prev: unknown = Reflect.get(HTMLDialogElement.prototype, "showModal");
  Reflect.set(HTMLDialogElement.prototype, "showModal", showModal);
  onTestFinished(() => {
    if (had) Reflect.set(HTMLDialogElement.prototype, "showModal", prev);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
    document.querySelector("dialog.zoomed")?.remove();
  });
  return showModal;
};

const forbidFrame: NonNullable<Serving["open"]> = () => Promise.resolve({ error: "Forbidden" });

const VIEW_RESULTS: Record<string, Record<string, unknown>> = {
  "agentpages/state/list": { documents: [], seq: 0 },
  "agentpages/state/get": { document: null },
  "agentpages/state/commits": { commits: [], seq: 0 },
};

const viewLink: Serving["link"] = {
  host: () => Promise.resolve({ kind: "result", result: { heads: {} } }),
  view: (req) => Promise.resolve({ kind: "result", result: VIEW_RESULTS[req.method] ?? {} }),
};

test("[DOC-54] embed view sets attributes, relays messages, ignores non-url updates, stops old channels, and handles detached frame", async () => {
  const ch1 = makeChannel();
  const ch2 = makeChannel();
  const open = vi
    .fn<Frames["open"]>()
    .mockResolvedValueOnce(okFrame("https://frame-1.pages.test/", ch1.channel))
    .mockResolvedValueOnce(okFrame("https://frame-2.pages.test/", ch2.channel))
    .mockResolvedValueOnce(REFUSED);
  const editor = mountEmbed(open);
  await tick();

  const embed = htmlIn(editor.element, "div[data-kind=embed]");
  const body = htmlIn(embed, ".embed-body");
  const frame = frameIn(body);
  expect([embed.contentEditable, body.className]).toStrictEqual(["false", "embed-body"]);

  globalThis.dispatchEvent(new MessageEvent("message", { data: "ping", origin: "https://frame-1.pages.test", source: frame.contentWindow }));
  expect(ch1.send).toHaveBeenCalledWith("ping");

  frame.remove();
  expect(() => { ch1.push("after-detach"); }).not.toThrow();

  editor.view.dispatch(editor.view.state.tr.setNodeAttribute(0, "align", "center"));
  await tick();
  expect(open).toHaveBeenCalledTimes(1);

  editor.view.dispatch(editor.view.state.tr.setNodeAttribute(0, "url", PAGE_B));
  await tick();
  expect(ch1.stop).toHaveBeenCalledTimes(1);

  editor.view.dispatch(editor.view.state.tr.setNodeAttribute(0, "url", "https://pages.test/p/timeout#secret"));
  await tick();
  expect(ch2.stop).toHaveBeenCalledTimes(1);
  expect(body.textContent).toBe("This page could not be opened. Try again later.");

  const ch3 = makeChannel();
  open.mockResolvedValueOnce(okFrame("https://frame-3.pages.test/", ch3.channel));
  editor.view.dispatch(editor.view.state.tr.setNodeAttribute(0, "url", PAGE_A));
  await tick();
  putNode(editor, { name: "textblock", attrs: { id: "p1", kind: "paragraph" } });
  expect(ch3.stop).toHaveBeenCalledTimes(1);
});

test("[DOC-54] embed view drops stale open results across reopen and destroy", async () => {
  const resolvers: ((value: Awaited<ReturnType<Frames["open"]>>) => void)[] = [];
  const open = vi.fn<Frames["open"]>(() => new Promise((resolve) => { resolvers.push(resolve); }));
  const editor = mountEmbed(open);
  const body = htmlIn(editor.element, ".embed-body");
  editor.view.dispatch(editor.view.state.tr.setNodeAttribute(0, "url", PAGE_B));
  putNode(editor, { name: "textblock", attrs: { id: "p1", kind: "paragraph" } });

  resolvers[0]?.(okFrame("https://frame-1.pages.test/", makeChannel().channel));
  await tick();
  expect(body.querySelector("iframe")).toBeNull();
});

test("[DOC-54] embed insert stops widget events, ignores selection on live widget, and closes only on Escape", async () => {
  const editor = mountWithFrames({ open: () => Promise.resolve(REFUSED) });
  setTwoParagraphs(editor.view);
  box(editor).focus();
  editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(editor.view.state.doc, editor.view.state.doc.child(0).nodeSize + 1)));
  await type(editor, "/page");
  press(editor, "Enter");
  await Promise.resolve();

  const form = htmlIn(editor.element, "form.embed-ask");
  const input = inputIn(form, "input");

  pressKey(input, "a");
  expect([
    editor.element.querySelector("form.embed-ask") !== null,
    pressKey(input, "Enter").defaultPrevented,
    editor.view.state.doc.childCount,
  ]).toStrictEqual([true, false, 2]);

  await collapseSelectionTo(editor, form);
  expect(editor.view.state.selection.from).toBe(1);

  pressKey(input, "Escape");
  expect(editor.element.querySelector("form.embed-ask")).toBeNull();
});

test("[DOC-54] mountDocView forwards frames capability to the editor", async () => {
  const [hostPort, viewPort] = portPair();
  const timers = manualTimers();
  const served: Serving = { url: LINK, viewId: VIEW_ID, version: SHOWN, capability: CAPABILITY, access: "write", link: viewLink, on: () => {}, open: forbidFrame };
  const mountedHost = serve(served, { port: hostPort, timers, now: timers.now, sight: LOOKING, places: ROOM, id: counter("host-"), random: () => 0.5 });
  const meta = document.createElement("meta");
  meta.name = "scripts-origin";
  meta.content = SCRIPTS_ORIGIN;
  document.head.append(meta);
  const element = document.createElement("main");
  document.body.append(element);
  onTestFinished(() => {
    void mountedHost.close();
    element.remove();
    meta.remove();
  });

  await mountDocView(element, { port: viewPort, timers, clock: { now: timers.now }, random: () => 0.5, opId: counter("00000000-0000-4000-8000-"), report: () => {} });
  await vi.waitFor(() => { expect(box({ element }).getAttribute("contenteditable")).toBe("true"); });
  box({ element }).focus();
  getSelection()?.collapse(htmlIn(element, ".ProseMirror p"), 0);
  await type({ element }, "/page");
  press({ element }, "Enter");
  await Promise.resolve();
  expect(element.querySelector("form.embed-ask")).not.toBeNull();
});

test("[DOC-45] pictures plugin wires hidden file picker, paste, drop, and cleanup", async () => {
  const put = vi.fn<Files["put"]>(putOk);
  const editor = mounted("write", { files: stubFiles(put) });
  reset(editor);

  const input = inputIn(editor.element, "input[type=file]");
  expect([input.type, input.accept, input.hidden]).toStrictEqual(["file", "image/*", true]);
  const clicks = vi.spyOn(input, "click").mockImplementation(() => {});

  editor.view.dispatch(editor.view.state.tr.insertText("a", 1));
  expect(clicks).toHaveBeenCalledTimes(0);

  box(editor).focus();
  await type(editor, " /picture");
  press(editor, "Enter");
  expect(clicks).toHaveBeenCalledTimes(1);

  editor.view.dispatch(editor.view.state.tr.insertText("b", 1));
  expect(clicks).toHaveBeenCalledTimes(1);

  attachFiles(input, [pngFile("picked_one.png")]);
  input.dispatchEvent(new Event("change"));
  await vi.waitFor(() => { expect(put).toHaveBeenCalledTimes(1); });
  expect(editor.view.state.doc.toString()).toContain("picture");

  box(editor).dispatchEvent(pasteFileEvent("pasted-two.png"));
  await vi.waitFor(() => { expect(put).toHaveBeenCalledTimes(2); });

  vi.spyOn(editor.view, "posAtCoords").mockReturnValue({ pos: 1, inside: 0, affinity: 0 });
  box(editor).dispatchEvent(Object.assign(new Event("drop", { bubbles: true, cancelable: true }), { dataTransfer: { files: [pngFile("dropped-three.png")], getData: () => "" } }));
  await vi.waitFor(() => { expect(put).toHaveBeenCalledTimes(3); });

  editor.close();
  expect(editor.element.querySelector("input[type=file]")).toBeNull();
});

test("[DOC-46] [DOC-53] picture zoom falls back to Picture aria-label and resize cleans up listeners", () => {
  const editor = mounted("write", { files: stubFiles(putOk) });
  reset(editor);
  putNode(editor, { name: "picture", attrs: { id: "p1", file: "pic-1", alt: "", caption: "", width: null, align: null } });

  const figure = htmlIn(editor.element, "figure[data-kind=picture]");
  const showModal = stubShowModal();
  htmlIn(figure, ".picture-zoom").click();
  const dialog = htmlIn(document.body, "dialog.zoomed");
  expect(dialog.getAttribute("aria-label")).toBe("Picture");
  expect(showModal).toHaveBeenCalledTimes(1);
  dialog.dispatchEvent(new Event("close"));

  const grip = htmlIn(figure, ".picture-grip");
  vi.spyOn(figure, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 300, 200));
  const down = new PointerEvent("pointerdown", { clientX: 100, bubbles: true, cancelable: true });
  grip.dispatchEvent(down);
  expect(down.defaultPrevented).toBe(true);
  globalThis.dispatchEvent(new PointerEvent("pointermove", { clientX: 140 }));
  expect(figure.style.width).toBe("340px");
  globalThis.dispatchEvent(new PointerEvent("pointerup", { clientX: 160 }));
  expect(editor.view.state.doc.child(0).attrs.width).toBe(360);
  globalThis.dispatchEvent(new PointerEvent("pointermove", { clientX: 220 }));
  expect(figure.style.width).toBe("360px");
  globalThis.dispatchEvent(new PointerEvent("pointerup", { clientX: 220 }));
  expect(editor.view.state.doc.child(0).attrs.width).toBe(360);
});
