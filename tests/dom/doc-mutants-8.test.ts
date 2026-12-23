import { TOOL_SCHEMAS, validate } from "@agentpages/protocol";
import { TextSelection } from "prosemirror-state";
import { afterEach, expect, test, vi } from "vitest";
import { box, editing, press, selectAll, type } from "../support/doc-editor.ts";
import { linesOf, pairOn, passForYjs } from "../support/doc-pair.ts";
import { click, posOf } from "../support/doc-caret.ts";
import { editingTable } from "../support/doc-tables.ts";

const optionLabels = (root: ParentNode): (string | null)[] =>
  [...root.querySelectorAll("[role=listbox][aria-label=Insert] [role=option]")].map((el) => el.getAttribute("aria-label"));

const firstChildTags = (root: ParentNode, selector: string): string[] => {
  const host = root.querySelector(selector);
  return host === null ? [] : [...host.children].slice(0, 3).map((el) => el.getAttribute("aria-label") ?? el.className);
};

const attrOf = (root: ParentNode, [selector, name]: [string, string]): string | null =>
  root.querySelector(selector)?.getAttribute(name) ?? null;

afterEach(() => {
  vi.restoreAllMocks();
});

test("[DOC-7] [DOC-12] [DOC-14] page style button defaults, slash heading and numbered keywords, and width schema error", async () => {
  const editor = editing(["|"]);
  expect([attrOf(editor.element, ['button[aria-label="Page style"]', "class"]), attrOf(editor.element, ['button[aria-label="Page style"]', "tabindex"])]).toStrictEqual([
    "look-button",
    null,
  ]);

  click(editor, "Page style");
  expect(attrOf(editor.element, ['[role=dialog][aria-label="Page style"] [aria-label="Page"] [aria-label="Normal"]', "aria-pressed"])).toBe("true");

  await type(editor, "/title");
  expect(optionLabels(editor.element)).toStrictEqual(["Heading 1", "Heading 2", "Heading 3", "Heading 4", "Heading 5", "Heading 6"]);

  const numbered = editing(["|"]);
  await type(numbered, "/numbers");
  expect(optionLabels(numbered.element)).toStrictEqual(["Numbered list"]);

  const badWidth = validate(TOOL_SCHEMAS.doc_edit.params, {
    opId: "00000000-0000-4000-8000-000000000000",
    pageId: "00000000-0000-4000-8000-000000000000",
    ops: [{ op: "set", target: { root: true }, width: "huge" }],
  });
  expect(badWidth).toStrictEqual({
    ok: false,
    issues: [{ path: ["ops", 0, "width"], message: 'must be "normal", "wide" or a whole number of pixels, not the text "huge".' }],
  });
});

test("[DOC-9] [DOC-14] [DOC-76] block menu order, heading shortcut, bulleted state, right shortcut, and justify state", () => {
  const editor = editing(["alpha|"]);
  press(editor, "Ctrl-/");
  const dialog = "[role=dialog][aria-label=Block]";

  expect(firstChildTags(editor.element, dialog)).toStrictEqual(["Text", "tools headings", "Bulleted list"]);
  expect(attrOf(editor.element, [`${dialog} [aria-label="Heading 1"]`, "title"])).toMatch(/^Heading 1 \((?:Ctrl\+Alt\+|⌥⌘)1\)$/u);
  expect(attrOf(editor.element, [`${dialog} [aria-label="Bulleted list"]`, "aria-pressed"])).toBe("false");
  expect(attrOf(editor.element, [`${dialog} [aria-label="Align right"]`, "title"])).toMatch(/^Align right \((?:Shift\+Ctrl\+|⇧⌘)R\)$/u);

  click(editor, "Justify");
  press(editor, "Ctrl-/");
  expect(attrOf(editor.element, [`${dialog} [aria-label="Justify"]`, "aria-pressed"])).toBe("true");
});

test("[DOC-15] [DOC-26] [DOC-27] [DOC-7] toggle flips under AllSelection and cross-table cell selection targets document blocks", () => {
  const toggle = editing(["v header|", "  body"]);
  selectAll(toggle);
  box(toggle).querySelector<HTMLElement>('[data-kind="toggle"] .arrow')?.click();
  expect(attrOf(box(toggle), ['[data-kind="toggle"]', "data-open"])).toBe("true");

  const tables = editingTable("| a | b |\n| --- | --- |\n| c | d |\n\nmiddle\n\n| e | f |\n| --- | --- |\n| g | h |");
  const aPos = posOf(tables, "a");
  const ePos = posOf(tables, "e");
  tables.view.dispatch(tables.view.state.tr.setSelection(TextSelection.create(tables.view.state.doc, aPos, ePos)));
  press(tables, "Ctrl-Alt-1");
  expect([tables.view.state.doc.resolve(aPos).parent.attrs.kind, tables.view.state.doc.child(1).attrs.kind]).toStrictEqual(["paragraph", "heading"]);
});

test("[PROSE-19] [LIVE-18] undo ignores remote delete weight during capture window", async () => {
  const remote = await pairOn([{ text: `${"x".repeat(220)}base` }], { seed: 81, maxUpdateBytes: 250 });
  passForYjs(1000);
  const { view: oneView } = remote.one.opened;
  oneView.dispatch(oneView.state.tr.insertText("1", oneView.state.doc.content.size - 1));
  const { view: twoView } = remote.two.opened;
  twoView.dispatch(twoView.state.tr.delete(1, 221));
  await remote.doc.rest();
  passForYjs(100);
  oneView.dispatch(oneView.state.tr.insertText("2", oneView.state.doc.content.size - 1));
  const spy = vi.spyOn(oneView, "dispatch");
  press(remote.one.opened, "Ctrl-z");
  await remote.doc.rest();
  expect([spy.mock.calls.filter(([tr]) => tr.docChanged).length, linesOf(remote.one)]).toStrictEqual([1, ["base"]]);
});
