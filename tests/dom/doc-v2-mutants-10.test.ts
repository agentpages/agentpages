import { EditorState, TextSelection } from "prosemirror-state";
import { expect, test, vi } from "vitest";
import { type Editor, editing, madeAgain, mounted, page, press, reset, type } from "../support/doc-editor.ts";
import { htmlIn, scriptFor, selectIn, setGlobal, tick } from "../support/v2-dom.ts";

const decoCount = (value: unknown): number => {
  const fn: unknown = typeof value === "object" && value !== null ? Reflect.get(value, "find") : null;
  if (typeof fn !== "function") return -1;
  const items: unknown = Reflect.apply(fn, value, []);
  return Array.isArray(items) ? items.length : -1;
};

const codeBlock = (editor: Editor, spec: { language: string; text: string }): void => {
  const { state } = editor.view;
  const content = spec.text === "" ? undefined : state.schema.text(spec.text);
  editor.view.dispatch(state.tr.replaceWith(0, state.doc.content.size, state.schema.node("textblock", { id: "b1", kind: "code", language: spec.language }, content)));
};

const withMarked = (origin: string, value: unknown): Editor => {
  const editor = mounted("write", { scriptsOrigin: origin });
  setGlobal("marked", value);
  reset(editor);
  return editor;
};

const loadScriptAt = (origin: string): void => {
  scriptFor(origin).dispatchEvent(new Event("load"));
};

const tokensIn = (editor: Editor): [string, string][] =>
  [...editor.element.querySelectorAll(".ProseMirror [class^=tk-]")].map((span) => [span.className, span.textContent]);

test("[DOC-40] [DOC-47] visual choices omit picture and page without ports and keep existing text", async () => {
  const editor = editing(["|"]);
  await type(editor, "/");
  const menuText = htmlIn(editor.element, "#slash-list").textContent;
  expect(menuText).not.toContain("Picture");
  expect(menuText).not.toContain("Page");
  expect(menuText).toContain("Chart");
  press(editor, "Escape");

  const kept = editing(["existing|"]);
  await type(kept, " /csv");
  press(kept, "Enter");
  expect(kept.view.state.doc.child(0).attrs.language).toBe("csv");
  expect(kept.view.state.doc.child(0).textContent).toBe("existing ");
});

test.each<{ slash: string; lang: string; starter: string }>([
  { slash: "/bars", lang: "chart", starter: '{"mark": "bar", "x": "Month", "y": ["Sales"]}\n\nMonth,Sales\nJan,10\nFeb,14\nMar,12' },
  { slash: "/vector", lang: "svg", starter: '<svg viewBox="0 0 240 80" xmlns="http://www.w3.org/2000/svg">\n  <rect x="4" y="4" width="232" height="72" rx="12" fill="none" stroke="currentColor"/>\n  <text id="label" x="120" y="46" text-anchor="middle" fill="currentColor">A label</text>\n</svg>' },
  { slash: "/math", lang: "latex", starter: String.raw`e^{i\pi} + 1 = 0` },
  { slash: "/flowchart", lang: "mermaid", starter: "flowchart LR\n  A[Start] --> B[Finish]" },
  { slash: "/comma", lang: "csv", starter: "Name,Count\nApples,3\nPears,5" },
  { slash: "/exhibit", lang: "markdown", starter: "# A heading\n\nSome *words*, and a list:\n\n- one\n- two" },
])("[DOC-47] [DOC-49] [DOC-41] [DOC-42] [DOC-43] [DOC-44] slash $slash seeds $lang starter", async ({ slash, lang, starter }) => {
  const fresh = editing(["|"]);
  await type(fresh, slash);
  press(fresh, "Enter");
  expect(fresh.view.state.doc.child(0).attrs.language).toBe(lang);
  expect(fresh.view.state.doc.child(0).textContent).toBe(starter);
});

test("[DOC-40] language picker lists all built-in languages and appends custom ones", () => {
  const editor = mounted("write");
  reset(editor);
  codeBlock(editor, { language: "ts", text: "const a = 1;" });
  const picker = selectIn(editor.element, "select[aria-label=Language]");
  expect([...picker.options].map((opt) => `${opt.value}=${opt.textContent}`).join("|")).toBe(
    "=Plain text|ts=TypeScript|js=JavaScript|python=Python|json=JSON|html=HTML|css=CSS|sql=SQL|bash=Shell|go=Go|rust=Rust|java=Java|c=C|yaml=YAML|chart=Chart|svg=Drawing (SVG)|latex=Formula (LaTeX)|mermaid=Diagram (Mermaid)|csv=Data grid (CSV)|markdown=Markdown, shown",
  );

  codeBlock(editor, { language: "zig", text: "const x = 1;" });
  expect([...picker.options].map((opt) => opt.value).at(-1)).toBe("zig");
});

test("[DOC-40] syntax highlighting tokenizes C-like, Python, SQL, and JSON and survives selection changes", () => {
  const editor = mounted("write");
  reset(editor);

  codeBlock(editor, { language: "ts", text: '// hi\nconst x = `a` + 0xff;' });
  expect(tokensIn(editor)).toStrictEqual([
    ["tk-comment", "// hi"],
    ["tk-keyword", "const"],
    ["tk-string", "`a`"],
    ["tk-number", "0xff"],
  ]);

  editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(editor.view.state.doc, 2)));
  expect(tokensIn(editor).length).toBe(4);

  codeBlock(editor, { language: "python", text: "# note\ndef f(): return True" });
  expect(tokensIn(editor)).toStrictEqual([
    ["tk-comment", "# note"],
    ["tk-keyword", "def"],
    ["tk-keyword", "return"],
    ["tk-keyword", "True"],
  ]);

  codeBlock(editor, { language: "SQL", text: "-- q\nSELECT 1 FROM t" });
  expect(tokensIn(editor)).toStrictEqual([
    ["tk-comment", "-- q"],
    ["tk-keyword", "SELECT"],
    ["tk-number", "1"],
    ["tk-keyword", "FROM"],
  ]);

  codeBlock(editor, { language: "json", text: '{"a": true, "n": 3.5}' });
  expect(tokensIn(editor)).toStrictEqual([
    ["tk-string", '"a"'],
    ["tk-keyword", "true"],
    ["tk-string", '"n"'],
    ["tk-number", "3.5"],
  ]);
});

test("[DOC-40] syntax highlighting tokenizes HTML, CSS, LaTeX, and skips unknown languages", () => {
  const editor = mounted("write");
  reset(editor);

  codeBlock(editor, { language: "html", text: `<!-- c --><div id="ab" data-x='cd' data-y=""></div>` });
  expect(tokensIn(editor)).toStrictEqual([
    ["tk-comment", "<!-- c -->"],
    ["tk-keyword", "<div"],
    ["tk-string", '"ab"'],
    ["tk-string", "'cd'"],
    ["tk-string", '""'],
    ["tk-keyword", ">"],
    ["tk-keyword", "</div"],
    ["tk-keyword", ">"],
  ]);

  codeBlock(editor, { language: "css", text: "/* c */ a { color: red !important; }" });
  expect(tokensIn(editor)).toStrictEqual([
    ["tk-comment", "/* c */"],
    ["tk-keyword", "important"],
  ]);
  const highlightPlugin = editor.view.state.plugins.find((plugin) => Reflect.get(plugin, "key") === "highlight$");
  expect(highlightPlugin).toBeDefined();
  expect(decoCount(highlightPlugin?.props.decorations?.call(highlightPlugin, editor.view.state))).toBe(2);

  codeBlock(editor, { language: "latex", text: "% c\n\\frac{12.34}{2} 1.x" });
  expect(tokensIn(editor)).toStrictEqual([
    ["tk-comment", "% c"],
    ["tk-keyword", "\\frac"],
    ["tk-number", "12.34"],
    ["tk-number", "2"],
    ["tk-number", "1"],
  ]);

  codeBlock(editor, { language: "unknown", text: "const x = 1;" });
  expect([tokensIn(editor), decoCount(highlightPlugin?.props.decorations?.call(highlightPlugin, editor.view.state))]).toStrictEqual([[], 0]);

  const { state } = editor.view;
  editor.view.dispatch(state.tr.replaceWith(0, state.doc.content.size, state.schema.node("textblock", { id: "p1", kind: "paragraph", language: "js" }, state.schema.text("const x = 1;"))));
  expect(tokensIn(editor)).toStrictEqual([]);

  codeBlock(editor, { language: "js", text: "const x = 1;" });
  const fresh = EditorState.create({ doc: editor.view.state.doc, plugins: editor.view.state.plugins });
  expect(decoCount(highlightPlugin?.props.decorations?.call(highlightPlugin, fresh))).toBe(2);
});

test.each([
  ["https://exhibit-null.test", null],
  ["https://exhibit-str.test", "bad"],
  ["https://exhibit-fn.test", { parse: 123 }],
] as const)("[DOC-44] markdown exhibit rejects invalid marked (%s)", async (origin, bad) => {
  const badEditor = withMarked(origin, bad);
  codeBlock(badEditor, { language: "markdown", text: "# Hi" });
  loadScriptAt(origin);
  await tick();
  expect(htmlIn(badEditor.element, ".problem").textContent).toBe("The library that shows Markdown is not what was expected.");
});

test("[DOC-44] markdown exhibit sanitizes HTML output", async () => {
  const okOrigin = "https://exhibit-ok.test";
  const html = [
    "<p>hi</p><script>alert(1)</script><style>body{}</style>",
    "<div><span>wrap</span></div>",
    '<ol start="3"><li><input type="checkbox" checked>item</li></ol>',
    "<ol><li>plain</li></ol>",
    '<table><thead><tr><th align="right">H</th></tr></thead><tbody><tr><td align="center">D</td></tr></tbody></table>',
    '<a href="https://example.com" onclick="evil()">ok</a>',
    '<a href="javascript:alert(1)">js</a><a href="#sec">hash</a>',
  ].join("");
  const parse = vi.fn<() => string>(() => html);
  const okEditor = withMarked(okOrigin, { parse });
  codeBlock(okEditor, { language: "markdown", text: "# Demo" });
  loadScriptAt(okOrigin);
  await tick();

  expect(parse).toHaveBeenCalledWith("# Demo", { async: false });
  const exhibit = htmlIn(okEditor.element, ".exhibit");
  expect([exhibit.querySelector("script"), exhibit.querySelector("style"), exhibit.querySelector("div")]).toStrictEqual([null, null, null]);
  expect([exhibit.textContent.includes("wrap"), exhibit.textContent.includes("body{}")]).toStrictEqual([true, false]);
  const lists = [...exhibit.querySelectorAll("ol")];
  expect(lists.map((ol) => ol.getAttribute("start"))).toStrictEqual(["3", null]);
  const boxEl = htmlIn(exhibit, "input");
  expect([boxEl.getAttribute("type"), boxEl.hasAttribute("checked"), boxEl.getAttribute("disabled")]).toStrictEqual(["checkbox", true, ""]);
  expect(htmlIn(exhibit, "th").getAttribute("align")).toBe("right");
  expect(htmlIn(exhibit, "td").getAttribute("align")).toBe("center");
  const links = [...exhibit.querySelectorAll("a")];
  expect(links.map((a) => [a.getAttribute("href"), a.hasAttribute("onclick")])).toStrictEqual([
    ["https://example.com", false],
    [null, false],
    [null, false],
  ]);
});

const timeoutCall = (): Promise<{ ok: false; fault: { kind: "timeout" } }> => Promise.resolve({ ok: false, fault: { kind: "timeout" } });

test("[DOC-47] [DOC-45] [DOC-46] slash menu lists all visual labels, icons, and search keywords", async () => {
  const editor = mounted("write", { files: { get: timeoutCall, put: timeoutCall, list: timeoutCall, delete: timeoutCall, export: timeoutCall, download: timeoutCall, import: timeoutCall }, frames: { open: timeoutCall } });
  reset(editor);
  editor.element.querySelector<HTMLElement>(".ProseMirror")?.focus();
  await type(editor, "/");
  const options = [...editor.element.querySelectorAll("[role=listbox][aria-label=Insert] [role=option]")];
  const byLabel = (label: string): Element | undefined => options.find((el) => el.textContent.trim() === label);
  expect(["Chart", "Drawing", "Formula", "Diagram", "Data grid", "Markdown, shown", "Picture", "Page"].every((label) => byLabel(label) !== undefined)).toBe(true);
  expect(byLabel("Page")?.querySelector("svg path")?.getAttribute("d")).toBe("M8 5H5v10h10v-3M11 4h5v5M16 4l-7 7");
  expect(byLabel("Chart")?.querySelector("svg path")?.getAttribute("d")).toBe("M7 6l-4 4 4 4M13 6l4 4-4 4");

  await type(editor, "photo");
  expect([...editor.element.querySelectorAll("[role=listbox][aria-label=Insert] [role=option]")].map((el) => el.textContent.trim())).toStrictEqual(["Picture"]);
  press(editor, "Escape");
  editor.view.dispatch(editor.view.state.tr.replaceWith(0, editor.view.state.doc.content.size, editor.view.state.schema.node("textblock", { id: "b2", kind: "paragraph" })));
  await type(editor, "/widget");
  expect([...editor.element.querySelectorAll("[role=listbox][aria-label=Insert] [role=option]")].map((el) => el.textContent.trim())).toStrictEqual(["Page"]);

  codeBlock(editor, { language: "latex", text: "\\begin{a}\\end{b} {" });
  await tick();
  expect(htmlIn(editor.element, ".problem").textContent).toContain("\n");
});

test("[DOC-56] opening a new document state preserves caret position", () => {
  const editor = editing(["alpha|beta"]);
  madeAgain(editor, ["alpha beta"]);
  expect(page(editor)).toStrictEqual(["alpha| beta"]);
});
