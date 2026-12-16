import type { CallResult, Files } from "@agentpages/client";
import type { FileInfo } from "@agentpages/protocol";
import { TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { box, type Editor, mounted, reset } from "../support/doc-editor.ts";

type FilePayload = CallResult<{ file: FileInfo; bytes: Uint8Array }>;

const MISSING: CallResult<never> = { ok: false, fault: { kind: "timeout" } };

const failFile = (): Promise<CallResult<never>> => Promise.resolve(MISSING);

const chartFor = (file: string): string => JSON.stringify({ mark: "bar", x: "Q", y: ["N"], file });

const pause = async (): Promise<void> => { await new Promise((done) => { setTimeout(done, 0); }); };

const deferredFiles = (): {
  files: Files;
  resolve: (id: string, value: FilePayload) => void;
} => {
  const pending = new Map<string, (value: FilePayload) => void>();
  const files: Files = {
    get: (id) => new Promise<FilePayload>((done) => { pending.set(id, done); }),
    put: failFile,
    list: failFile,
    delete: failFile,
    export: failFile,
    download: failFile,
    import: failFile,
  };
  return {
    files,
    resolve: (id, value) => {
      pending.get(id)?.(value);
      pending.delete(id);
    },
  };
};

const csvFile = (id: string, csv: string): FilePayload => ({
  ok: true,
  value: {
    file: { id, name: `${id}.csv`, mimeType: "text/csv", size: csv.length, updatedAt: "2026-01-01T00:00:00.000Z", updatedBy: { kind: "agent" } },
    bytes: new TextEncoder().encode(csv),
  },
});

const readyEditor = (files?: Files): Editor => {
  const editor = mounted("write", files === undefined ? {} : { files });
  reset(editor);
  return editor;
};

const setDoc = (editor: Editor, blocks: { kind: string; text: string; language?: string; id: string }[]): void => {
  const { state } = editor.view;
  const nodes = blocks.map(({ kind, text, language = "", id }) =>
    state.schema.node("textblock", { id, kind, language }, text === "" ? undefined : state.schema.text(text)));
  editor.view.dispatch(state.tr.replaceWith(0, state.doc.content.size, nodes));
};

const htmlOf = (root: ParentNode, selector: string): HTMLElement => {
  const el = root.querySelector(selector);
  if (el instanceof HTMLElement) return el;
  throw new TypeError(`Missing ${selector}`);
};

const selectOf = (root: ParentNode, selector: string): HTMLSelectElement => {
  const found = root.querySelector(selector);
  if (!(found instanceof HTMLSelectElement)) throw new TypeError(`Missing ${selector}`);
  return found;
};

const inputOf = (root: ParentNode, selector: string): HTMLInputElement => {
  const found = root.querySelector(selector);
  if (!(found instanceof HTMLInputElement)) throw new TypeError(`Missing ${selector}`);
  return found;
};

test("[DOC-40] code view exposes language picker options, attributes, and preserves options on text edits", () => {
  const editor = readyEditor();
  setDoc(editor, [{ id: "c1", kind: "code", language: "ts", text: "const x = 1;" }]);
  const pre = htmlOf(editor.element, "pre");
  const bar = htmlOf(pre, ".code-bar");
  const drawn = htmlOf(pre, ".drawn");
  const picker = selectOf(bar, "select");
  const firstOption = picker.options[0];

  expect([pre.dataset.kind, pre.dataset.language]).toStrictEqual(["code", "ts"]);
  expect([bar.contentEditable, drawn.contentEditable]).toStrictEqual(["false", "false"]);
  expect(picker.getAttribute("aria-label")).toBe("Language");
  expect(picker.options).toHaveLength(20);
  expect([...picker.options].filter(({ value }) => value === "ts")).toHaveLength(1);

  editor.view.dispatch(editor.view.state.tr.insertText(" ", 2));
  expect(picker.options[0]).toBe(firstOption);

  editor.view.dispatch(editor.view.state.tr.setNodeAttribute(0, "language", "ruby"));
  expect(picker.options).toHaveLength(21);
  expect([picker.options[20]?.value, picker.options[20]?.textContent]).toStrictEqual(["ruby", "ruby"]);
});

test("[DOC-51] clicking drawn code edits source, non-visual clears drawn, and problem uses status role", async () => {
  const editor = readyEditor();
  setDoc(editor, [
    { id: "p1", kind: "paragraph", text: "intro" },
    { id: "c1", kind: "code", language: "csv", text: "a,b\n1,2" },
  ]);
  await pause();
  const pos = editor.view.state.doc.child(0).nodeSize;
  const pre = htmlOf(editor.element, "pre");
  const drawn = htmlOf(pre, ".drawn");
  const tableBefore = htmlOf(drawn, "table.grid");

  editor.view.dispatch(editor.view.state.tr.setNodeAttribute(pos, "depth", 1));
  await pause();
  expect(drawn.querySelector("table.grid")).toBe(tableBefore);

  editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(editor.view.state.doc, 1)));
  tableBefore.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  expect(editor.view.state.selection.from).toBe(pos + editor.view.state.doc.child(1).nodeSize - 1);
  expect(pre.classList.contains("editing")).toBe(true);

  editor.view.dispatch(editor.view.state.tr.setNodeAttribute(pos, "language", "ts"));
  await pause();
  expect(drawn.childNodes).toHaveLength(0);

  editor.view.dispatch(editor.view.state.tr.setNodeAttribute(pos, "language", "csv"));
  await pause();
  expect(drawn.querySelector("table.grid")).not.toBeNull();

  editor.view.dispatch(editor.view.state.tr.setNodeAttribute(pos, "language", "chart"));
  await pause();
  expect(htmlOf(drawn, ".problem").getAttribute("role")).toBe("status");
});

test("[DOC-51] stale async code draws and errors are ignored and destroy invalidates multiple pending draws", async () => {
  const { files, resolve } = deferredFiles();
  const editor = readyEditor(files);
  setDoc(editor, [{ id: "c1", kind: "code", language: "chart", text: chartFor("f1") }]);
  setDoc(editor, [{ id: "c1", kind: "code", language: "chart", text: chartFor("f2") }]);
  resolve("f2", csvFile("f2", "Q,N\nQ1,10"));
  await pause();
  resolve("f1", csvFile("f1", "Q,N\nOLD,99"));
  await pause();

  expect([...editor.element.querySelectorAll(".chart .mark > title")].map(({ textContent }) => textContent)).toStrictEqual(["Q1 · N: 10"]);

  setDoc(editor, [{ id: "c1", kind: "code", language: "chart", text: chartFor("f3") }]);
  setDoc(editor, [{ id: "c1", kind: "code", language: "chart", text: chartFor("f4") }]);
  resolve("f4", csvFile("f4", "Q,N\nQ2,20"));
  await pause();
  resolve("f3", MISSING);
  await pause();

  expect(editor.element.querySelector(".drawn .problem")).toBeNull();

  setDoc(editor, [{ id: "c2", kind: "code", language: "chart", text: chartFor("d1") }]);
  const drawn = htmlOf(editor.element, "pre .drawn");
  drawn.replaceChildren();
  setDoc(editor, [{ id: "c2", kind: "code", language: "chart", text: chartFor("d2") }]);
  setDoc(editor, [{ id: "p1", kind: "paragraph", text: "gone" }]);
  resolve("d1", csvFile("d1", "Q,N\nAFTER,5"));
  await pause();

  expect(drawn.childNodes).toHaveLength(0);
});

test("[DOC-40] [DOC-50] converting code to paragraph replaces view and detached picker or label editor is safe", async () => {
  const editor = readyEditor();
  setDoc(editor, [{ id: "c1", kind: "code", language: "svg", text: '<svg viewBox="0 0 100 40"><text id="t" x="10" y="25">Start</text></svg>' }]);
  await pause();
  const picker = selectOf(editor.element, "pre .code-bar select");
  editor.element.querySelector(".drawn svg text.label")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  const labelInput = inputOf(editor.element, ".label-editor");

  editor.view.dispatch(editor.view.state.tr.setNodeAttribute(0, "kind", "paragraph"));
  expect(editor.element.querySelector("pre")).toBeNull();
  expect(editor.element.querySelector("p")).not.toBeNull();

  expect(() => {
    picker.value = "ts";
    picker.dispatchEvent(new Event("change"));
  }).not.toThrow();
  expect(() => {
    labelInput.value = "Later";
    labelInput.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
  }).not.toThrow();
});

test("[DOC-51] code view ignores DOM mutations on pre itself but still lets selection mutations update the editor", async () => {
  const editor = readyEditor();
  setDoc(editor, [
    { id: "p1", kind: "paragraph", text: "top" },
    { id: "c1", kind: "code", language: "ts", text: "hello" },
  ]);
  const pre = htmlOf(editor.element, "pre");
  const code = htmlOf(pre, "code");
  box(editor).focus();
  editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(editor.view.state.doc, 1)));

  const stray = document.createTextNode("IGNORED");
  pre.append(stray);
  await pause();
  expect(editor.view.state.doc.child(1).textContent).toBe("hello");
  expect(pre.contains(stray)).toBe(true);

  const selection = getSelection();
  selection?.collapse(pre, [...pre.childNodes].indexOf(code) + 1);
  document.dispatchEvent(new Event("selectionchange"));
  await pause();
  expect(editor.view.state.selection.from).toBeGreaterThan(editor.view.state.doc.child(0).nodeSize);
});

test("[DOC-45] [DOC-53] shown blocks set and clear data-align cleanly", () => {
  const editor = readyEditor();
  setDoc(editor, [{ id: "c1", kind: "code", language: "ts", text: "x" }]);
  const pre = htmlOf(editor.element, "pre");

  expect(Object.hasOwn(pre.dataset, "align")).toBe(false);
  editor.view.dispatch(editor.view.state.tr.setNodeAttribute(0, "align", "center"));
  expect(pre.dataset.align).toBe("center");
  editor.view.dispatch(editor.view.state.tr.setNodeAttribute(0, "align", null));
  expect(Object.hasOwn(pre.dataset, "align")).toBe(false);
});
