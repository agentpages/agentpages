import type { CallResult, Files } from "@agentpages/client";
import { BLOCK_ATTRIBUTE, type FileInfo } from "@agentpages/protocol";
import { expect, onTestFinished, test, vi } from "vitest";
import { box, copied, type Editor, mounted, reset, selectAll } from "../support/doc-editor.ts";
import { htmlIn, inputIn, scriptFor, setGlobal, svgIn, tick } from "../support/v2-dom.ts";

type FileOutcome = CallResult<{ file: FileInfo; bytes: Uint8Array }>;

const NO_FILE: CallResult<never> = { ok: false, fault: { kind: "timeout" } };
const UNEXPECTED = "The library that draws it is not what was expected.";

const mountOrigin = (scriptsOrigin: string, files?: Files): Editor => {
  const editor = mounted("write", files ? { scriptsOrigin, files } : { scriptsOrigin });
  reset(editor);
  return editor;
};

const setCode = (editor: Editor, spec: { language: string; source: string }): void => {
  const { state } = editor.view;
  const block = state.schema.node("textblock", { id: "c1", kind: "code", language: spec.language }, state.schema.text(spec.source));
  editor.view.dispatch(state.tr.replaceWith(0, state.doc.content.size, block));
};

const csvOutcome = (id: string, text: string): FileOutcome => {
  const bytes = new TextEncoder().encode(text);
  return {
    ok: true,
    value: {
      file: { id, name: id, mimeType: "text/csv", size: bytes.length, updatedAt: "2026-01-01T00:00:00.000Z", updatedBy: { kind: "agent" } },
      bytes,
    },
  };
};

const filesWith = (get: (id: string) => Promise<FileOutcome>): Files => ({
  get,
  put: () => Promise.resolve(NO_FILE),
  list: () => Promise.resolve(NO_FILE),
  delete: () => Promise.resolve(NO_FILE),
  export: () => Promise.resolve(NO_FILE),
  download: () => Promise.resolve(NO_FILE),
  import: () => Promise.resolve(NO_FILE),
});

const deferredFiles = (): { files: Files; resolve: (outcome: FileOutcome) => void } => {
  let finish: ((outcome: FileOutcome) => void) | undefined;
  const files = filesWith(() => new Promise((done) => { finish = done; }));
  return { files, resolve: (outcome) => { finish?.(outcome); } };
};

test("[DOC-42] [DOC-44] scripts load mermaid and marked with pinned path and SRI integrity", async () => {
  const mOrigin = "https://scripts-mermaid-sri.test";
  const mEditor = mountOrigin(mOrigin);
  setCode(mEditor, { language: "mermaid", source: "flowchart LR\n  A --> B" });
  const mScript = scriptFor(mOrigin);
  expect(mScript.src).toBe(`${mOrigin}/npm/mermaid@12.4.1/dist/mermaid.min.js`);
  expect(mScript.integrity).toBe("sha256-m1KT/UuT7oQQENEIkUfFhdKimn+WBQcNKg2NPDL5CCA=");

  const mkOrigin = "https://scripts-marked-sri.test";
  const mkEditor = mountOrigin(mkOrigin);
  setCode(mkEditor, { language: "markdown", source: "# Hi" });
  const mkScript = scriptFor(mkOrigin);
  expect(mkScript.src).toBe(`${mkOrigin}/npm/marked@18.4.1/lib/marked.umd.js`);
  expect(mkScript.integrity).toBe("sha256-N8v4bVoxXd7Fv9vkjk+qOB1Y8VvR/I0rME191yrf9rs=");
  await tick();
});

test.each<[string, unknown]>([
  ["https://m-null.test", null],
  ["https://m-str.test", "not-an-object"],
  ["https://m-bad.test", { render: 42 }],
])("[DOC-42] mermaid rejects invalid global at %s", async (origin, globalVal) => {
  const editor = mountOrigin(origin);
  setCode(editor, { language: "mermaid", source: "flowchart LR\n  A --> B" });
  setGlobal("mermaid", globalVal);
  scriptFor(origin).dispatchEvent(new Event("load"));
  await tick();
  expect(htmlIn(editor.element, ".problem").textContent).toBe(UNEXPECTED);
});

test("[DOC-42] [DOC-52] mermaid unwraps default export with dark theme and incrementing ids", async () => {
  const origin = "https://m-default.test";
  const initialize = vi.fn<(config: object) => void>();
  const render = vi.fn<(id: string, src: string) => Promise<{ svg: string }>>(() => Promise.resolve({ svg: "<svg></svg>" }));
  setGlobal("matchMedia", (q: string) => ({ matches: q === "(prefers-color-scheme: dark)" }));

  const editor = mountOrigin(origin);
  setCode(editor, { language: "mermaid", source: "flowchart LR\n  A --> B" });
  setGlobal("mermaid", { default: { initialize, render } });
  scriptFor(origin).dispatchEvent(new Event("load"));
  await tick();
  expect(initialize).toHaveBeenCalledWith(expect.objectContaining({ theme: "dark" }));
  const firstId = String(render.mock.calls[0]?.[0]);
  expect(firstId).toMatch(/^diagram-[1-9]\d*$/u);

  setCode(editor, { language: "mermaid", source: "flowchart LR\n  A --> C" });
  await tick();
  const secondId = String(render.mock.calls[1]?.[0]);
  expect(Number(secondId.replace("diagram-", ""))).toBe(Number(firstId.replace("diagram-", "")) + 1);
});

test("[DOC-47] [DOC-51] drawn reports missing files port, unreadable file, and multi-error chart rows", async () => {
  const noFiles = mounted("write");
  reset(noFiles);
  setCode(noFiles, { language: "chart", source: '{"mark":"bar","x":"Month","y":["Sales"],"file":"sales.csv"}' });
  await tick();
  expect(htmlIn(noFiles.element, ".problem").textContent).toBe("The file sales.csv of the page could not be read.");

  const failing = mounted("write", { files: filesWith(() => Promise.resolve(NO_FILE)) });
  reset(failing);
  setCode(failing, { language: "chart", source: '{"mark":"bar","x":"Month","y":["Sales"],"file":"missing.csv"}' });
  await tick();
  expect(htmlIn(failing.element, ".problem").textContent).toBe("The file missing.csv of the page could not be read.");

  const badCsv = mounted("write", { files: filesWith((id) => Promise.resolve(csvOutcome(id, "Other\n1"))) });
  reset(badCsv);
  setCode(badCsv, { language: "chart", source: '{"mark":"bar","x":"Month","y":["Sales","Cost"],"file":"bad.csv"}' });
  await tick();
  expect(htmlIn(badCsv.element, ".problem").textContent).toContain("\n");
});

test("[DOC-50] [DOC-40] drawing blur after Escape does not relabel, and code view focuses, handles detach, and cancels draw on destroy", async () => {
  const editor = mounted("write");
  reset(editor);
  setCode(editor, { language: "svg", source: '<svg viewBox="0 0 100 40" xmlns="http://www.w3.org/2000/svg"><text id="lbl" x="10" y="20">Old</text></svg>' });
  await tick();

  svgIn(editor.element, "text[data-label=lbl]").dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  const input = inputIn(editor.element, "input.label-editor");
  input.value = "New";
  input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  input.dispatchEvent(new FocusEvent("blur"));
  expect(editor.view.state.doc.child(0).textContent).toContain("Old");

  const other = document.createElement("button");
  document.body.append(other);
  onTestFinished(() => { other.remove(); });
  other.focus();
  const drawn = htmlIn(editor.element, ".drawn");
  drawn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  expect(document.activeElement).toBe(box(editor));

  const { state } = editor.view;
  editor.view.dispatch(state.tr.replaceWith(0, state.doc.content.size, state.schema.node("textblock", { id: "p1", kind: "paragraph" })));
  expect(() => { drawn.dispatchEvent(new MouseEvent("click", { bubbles: true })); }).not.toThrow();

  const slow = deferredFiles();
  const deferred = mounted("write", { files: slow.files });
  reset(deferred);
  setCode(deferred, { language: "chart", source: '{"mark":"bar","x":"M","y":["V"],"file":"slow.csv"}' });
  const slowDrawn = htmlIn(deferred.element, ".drawn");
  deferred.view.dispatch(deferred.view.state.tr.replaceWith(0, deferred.view.state.doc.content.size, deferred.view.state.schema.node("textblock", { id: "p2", kind: "paragraph" })));
  slow.resolve(csvOutcome("slow.csv", "M,V\nJan,10"));
  await tick();
  expect(slowDrawn.children.length).toBe(0);
});

test("[DOC-40] [DOC-45] [DOC-54] [DOC-26] [DOC-47] schema serializes code, picture, embed; atom swaps types; table sets block id; area path uses L", async () => {
  const editor = mounted("write");
  reset(editor);

  setCode(editor, { language: "ts", source: "const x = 1;" });
  selectAll(editor);
  const codeHtml = copied(editor);
  expect(codeHtml).toContain('data-language="ts"');
  expect(codeHtml).toContain('data-kind="code"');

  const { state } = editor.view;
  editor.view.dispatch(state.tr.replaceWith(0, state.doc.content.size, state.schema.node("picture", { id: "pic1", file: "f1", alt: "Cat", caption: "Hi", width: 240, align: null })));
  selectAll(editor);
  const picHtml = copied(editor);
  expect(picHtml).toContain('data-file="f1"');
  expect(picHtml).toContain("width: 240px");

  editor.view.dispatch(editor.view.state.tr.replaceWith(0, editor.view.state.doc.content.size, state.schema.node("textblock", { id: "p1", kind: "paragraph" })));
  expect(editor.element.querySelector("figure[data-kind=picture]")).toBeNull();

  editor.view.dispatch(editor.view.state.tr.replaceWith(0, editor.view.state.doc.content.size, state.schema.node("embed", { id: "e1", url: "https://pages.test/p/x#s" })));
  selectAll(editor);
  const embedHtml = copied(editor);
  expect(embedHtml).toContain('data-kind="embed"');
  expect(embedHtml).toContain('data-url="https://pages.test/p/x#s"');

  const cell = state.schema.node("cell", {}, state.schema.node("textblock", { id: "c1", kind: "paragraph" }));
  const table = state.schema.node("table", { id: "tbl-9", depth: 0, header: false }, state.schema.node("row", {}, cell));
  editor.view.dispatch(editor.view.state.tr.replaceWith(0, editor.view.state.doc.content.size, table));
  expect(htmlIn(editor.element, ".table").getAttribute(BLOCK_ATTRIBUTE)).toBe("tbl-9");

  setCode(editor, { language: "chart", source: '{"mark":"area","x":"M","y":["V"]}\n\nM,V\nJan,10\nFeb,20' });
  await tick();
  const d = String(svgIn(editor.element, "path.area").getAttribute("d"));
  expect(d.startsWith("M")).toBe(true);
  expect(d.endsWith("Z")).toBe(true);
  expect(d.split("M").length).toBe(2);
});
