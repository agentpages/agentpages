import type { FrameChannel, Frames } from "@agentpages/client";
import { TextSelection } from "prosemirror-state";
import { expect, test, vi } from "vitest";
import { box, type Editor, mounted, press, reset, selectBlock, type } from "../support/doc-editor.ts";
import { collapseSelectionTo, frameIn, htmlIn, imageIn, inputIn, pressKey, scriptFor, selectIn, setGlobal, setTwoParagraphs, svgIn, tick } from "../support/v2-dom.ts";

const noop = (): void => {};

const makeFrame = (spec: { access: "private" | "link-read" | "link-write"; send?: (msg: unknown) => void; onListen?: (fn: (msg: unknown) => void) => void }): Awaited<ReturnType<Frames["open"]>> => {
  const send = spec.send ?? vi.fn<(msg: unknown) => void>();
  const channel: FrameChannel = {
    send,
    listen: (fn) => {
      spec.onListen?.(fn);
      return noop;
    },
  };
  return { ok: true, value: { src: "https://embed.example/frame", title: "Doc", access: spec.access, channel } };
};

const openEmbed = async (editor: Editor, url: string): Promise<void> => {
  const { state } = editor.view;
  editor.view.dispatch(state.tr.replaceWith(0, state.doc.content.size, state.schema.node("embed", { id: "e1", url })));
  await tick();
};

const codeBlock = (editor: Editor, spec: { language: string; text: string }): void => {
  const { tr, doc, schema } = editor.view.state;
  const node = schema.node("textblock", { id: "c1", kind: "code", language: spec.language }, schema.text(spec.text));
  editor.view.dispatch(tr.replaceWith(0, doc.content.size, node));
};

const propOf = (value: unknown, key: string): unknown => (typeof value === "object" && value !== null ? Reflect.get(value, key) : null);

const firstSpecOf = (editor: Editor, pluginKey: string): unknown => {
  const plugin = editor.view.state.plugins.find((item) => Reflect.get(item, "key") === pluginKey);
  const decos: unknown = plugin?.props.decorations?.call(plugin, editor.view.state);
  const findFn = propOf(decos, "find");
  const found: unknown = typeof findFn === "function" ? Reflect.apply(findFn, decos, []) : [];
  return propOf(Array.isArray(found) ? found[0] : null, "spec");
};

const readyWithLinkRead = (): Editor => {
  const editor = mounted("write", { frames: { open: vi.fn<Frames["open"]>(() => Promise.resolve(makeFrame({ access: "link-read" }))) } });
  reset(editor);
  return editor;
};

test("[DOC-46] embed shows private, link-write, and NotFound text, keeps contentEditable false, and skips reopen on non-url updates", async () => {
  const open = vi.fn<Frames["open"]>()
    .mockResolvedValueOnce(makeFrame({ access: "private" }))
    .mockResolvedValueOnce(makeFrame({ access: "link-write" }))
    .mockResolvedValueOnce({ ok: false, fault: { kind: "failure", failure: { error: "NotFound", message: "gone", requestId: "r1", retryable: false } } });
  const editor = mounted("write", { frames: { open } });
  reset(editor);

  await openEmbed(editor, "https://pages.example/p/1");
  const dom = htmlIn(editor.element, "[data-kind=embed]");
  expect(dom.contentEditable).toBe("false");
  expect(htmlIn(dom, ".embed-title").textContent).toBe("Doc · Only its owner can open it");
  editor.view.dispatch(editor.view.state.tr.setNodeAttribute(0, "depth", 1));
  await tick();
  expect([open.mock.calls.length, htmlIn(editor.element, "[data-kind=embed]")]).toStrictEqual([1, dom]);

  await openEmbed(editor, "https://pages.example/p/2");
  expect(htmlIn(editor.element, ".embed-title").textContent).toBe("Doc · Anyone with the link can edit it");

  await openEmbed(editor, "https://pages.example/p/3");
  expect(htmlIn(editor.element, ".embed-refused").textContent).toBe("This page no longer exists.");
});

test("[DOC-46] embed relay filters source and origin, ignores detached postMessage, and removes listener on destroy", async () => {
  const send = vi.fn<(msg: unknown) => void>();
  let post: (msg: unknown) => void = noop;
  const open = vi.fn<Frames["open"]>(() => Promise.resolve(makeFrame({ access: "link-read", send, onListen: (fn) => { post = fn; } })));
  const editor = mounted("write", { frames: { open } });
  reset(editor);

  await openEmbed(editor, "https://pages.example/p/relay");
  const frame = frameIn(editor.element);
  const win = frame.contentWindow;

  globalThis.dispatchEvent(new MessageEvent("message", { source: win, origin: "https://other.example", data: "bad-origin" }));
  globalThis.dispatchEvent(new MessageEvent("message", { source: null, origin: "https://embed.example", data: "bad-source" }));
  expect(send).not.toHaveBeenCalled();

  globalThis.dispatchEvent(new MessageEvent("message", { source: win, origin: "https://embed.example", data: "good" }));
  expect(send).toHaveBeenCalledWith("good");

  Object.defineProperty(frame, "contentWindow", { value: null, configurable: true });
  expect(frame.contentWindow).toBeNull();
  expect(() => { post("after-detach"); }).not.toThrow();

  const removeSpy = vi.spyOn(globalThis, "removeEventListener");
  editor.close();
  globalThis.dispatchEvent(new MessageEvent("message", { source: win, origin: "https://embed.example", data: "after-close" }));
  expect(send).toHaveBeenCalledTimes(1);
  expect(removeSpy).toHaveBeenCalledWith("message", expect.any(Function));
});

test("[DOC-46] embed insert widget ignores DOM selection changes inside the form", async () => {
  const editor = readyWithLinkRead();
  setTwoParagraphs(editor.view);

  editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(editor.view.state.doc, 8)));
  box(editor).focus();
  await type(editor, "/page");
  press(editor, "Enter");

  const note = htmlIn(editor.element, ".embed-ask p");
  await collapseSelectionTo(editor, note);
  expect([editor.view.state.selection.from, firstSpecOf(editor, "embed-insert$")]).toStrictEqual([1, expect.objectContaining({ ignoreSelection: true })]);
});

test("[DOC-40] [DOC-45] [DOC-46] shown blocks stop editor events in own parts and pass through content events", async () => {
  const editor = readyWithLinkRead();

  codeBlock(editor, { language: "csv", text: "A,B\n1,2" });
  await tick();
  editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(editor.view.state.doc, 2)));
  expect(pressKey(selectIn(editor.element, "select[aria-label=Language]"), "Enter").defaultPrevented).toBe(false);
  expect(pressKey(htmlIn(editor.element, ".drawn"), "Enter").defaultPrevented).toBe(false);
  expect(editor.view.state.doc.child(0).textContent).toBe("A,B\n1,2");

  pressKey(htmlIn(editor.element, "code"), "Enter");
  expect(editor.view.state.doc.child(0).textContent).toBe("A\n,B\n1,2");

  const pic = editor.view.state.schema.node("picture", { id: "p1", file: "f1", alt: "Alt" });
  editor.view.dispatch(editor.view.state.tr.replaceWith(0, editor.view.state.doc.content.size, pic));
  const figure = htmlIn(editor.element, "figure[data-kind=picture]");
  editor.view.dispatch(editor.view.state.tr.setNodeAttribute(0, "align", "right"));
  expect(htmlIn(editor.element, "figure[data-kind=picture]")).toBe(figure);
  selectBlock(editor, 0);
  pressKey(inputIn(editor.element, "input[aria-label='Alt text']"), "Backspace");
  expect(editor.view.state.doc.child(0).type.name).toBe("picture");

  await openEmbed(editor, "https://pages.example/p/stop");
  selectBlock(editor, 0);
  pressKey(htmlIn(editor.element, ".embed-body"), "Backspace");
  expect(editor.view.state.doc.child(0).type.name).toBe("embed");
});

test("[DOC-47] [DOC-43] [DOC-51] chart fallback tick step and CSV quote, width, and grid rendering", async () => {
  const editor = mounted("write");
  reset(editor);

  codeBlock(editor, { language: "chart", text: '{"mark":"bar","x":"M","y":["V"]}\n\nM,V\nA,10\nB,30' });
  await tick();
  const labels = [...svgIn(editor.element, "svg.chart").querySelectorAll("text[text-anchor=end]")].map((el) => el.textContent);
  expect(labels).toStrictEqual(["0", "10", "20", "30"]);

  codeBlock(editor, { language: "csv", text: 'Name,Count\n"Apples,3' });
  await tick();
  expect(htmlIn(editor.element, ".problem").textContent).toContain("quote");

  codeBlock(editor, { language: "csv", text: "Name,Count\nApples,3,extra" });
  await tick();
  expect(htmlIn(editor.element, ".problem").textContent).toContain("Line 2");

  codeBlock(editor, { language: "csv", text: "Name,Count\nApples,3" });
  await tick();
  expect([...editor.element.querySelectorAll("table.grid thead th")].map((cell) => cell.textContent)).toStrictEqual(["Name", "Count"]);
  expect([...editor.element.querySelectorAll("table.grid tbody td")].map((cell) => cell.textContent)).toStrictEqual(["Apples", "3"]);
});

test("[DOC-42] mermaid uses default theme in light mode and sets first line as image alt", async () => {
  const origin = "https://mermaid-light.test";
  const initialize = vi.fn<(config: object) => void>();
  const render = vi.fn<() => Promise<{ svg: string }>>(() => Promise.resolve({ svg: "<svg></svg>" }));
  setGlobal("matchMedia", () => ({ matches: false }));
  setGlobal("mermaid", { initialize, render });

  const editor = mounted("write", { scriptsOrigin: origin });
  reset(editor);
  codeBlock(editor, { language: "mermaid", text: "flowchart LR\n  A --> B" });
  scriptFor(origin).dispatchEvent(new Event("load"));
  await tick();

  expect(initialize).toHaveBeenCalledWith({ startOnLoad: false, securityLevel: "strict", theme: "default", flowchart: { htmlLabels: false } });
  expect(imageIn(editor.element, "img.diagram").alt).toBe("flowchart LR");
});
