import { DOC_COLORS, TOOL_SCHEMAS, validate } from "@agentpages/protocol";
import { TextSelection } from "prosemirror-state";
import { afterEach, expect, test, vi } from "vitest";
import * as Y from "yjs";
import type { Typist } from "../support/doc-company.ts";
import { box, editing, mounted, others, paste, press, reset, type } from "../support/doc-editor.ts";
import { linesOf, pairOn, passForYjs } from "../support/doc-pair.ts";
import { caretAfter, click, posOf } from "../support/doc-caret.ts";
import { cellsBetween, editingTable } from "../support/doc-tables.ts";

const query = (root: ParentNode, selector: string): HTMLElement => {
  const found = root.querySelector(selector);
  if (!(found instanceof HTMLElement)) throw new TypeError(`Missing ${selector}`);
  return found;
};

const iconD = (root: ParentNode, label: string): string | null =>
  root.querySelector(`[aria-label="${label}"] svg path`)?.getAttribute("d") ?? null;

const labelsIn = (root: ParentNode, selector: string): (string | null)[] =>
  [...root.querySelectorAll(selector)].map((node) => node.getAttribute("aria-label"));

const yMap = (entries: Record<string, unknown>): Y.Map<unknown> => new Y.Map(Object.entries(entries));

const writeText = (typist: Typist, [pos, text]: [number, string]): void => {
  const { view } = typist.opened;
  view.dispatch(view.state.tr.insertText(text, pos));
};

afterEach(() => {
  vi.restoreAllMocks();
});

test("[DOC-7] [DOC-12] [DOC-14] [DOC-19] [DOC-20] [DOC-21] page style labels, slash menu class and keywords, footnote back link, and color schema errors", async () => {
  const editor = editing(["|"]);
  click(editor, "Page style");
  const style = query(editor.element, '[role=dialog][aria-label="Page style"]');
  expect(labelsIn(style, '[aria-label="Text"] button')).toStrictEqual(["Sans", "Serif", "Round", "Mono"]);
  expect(labelsIn(style, '[aria-label="Page"] button')).toStrictEqual(["Normal", "Wide"]);
  expect(style.querySelector('[aria-label="Headings"] [aria-label="Sans"]')?.getAttribute("aria-pressed")).toBe("true");
  query(style, '[aria-label="Text"] [aria-label="Serif"]').click();
  expect(style.querySelector('[aria-label="Headings"] [aria-label="Serif"]')?.getAttribute("aria-pressed")).toBe("true");
  query(style, '[aria-label="Headings"] [aria-label="Mono"]').click();
  expect(style.querySelector('[aria-label="Headings"] [aria-label="Mono"]')?.getAttribute("aria-pressed")).toBe("true");

  const list = query(editor.element, "[role=listbox][aria-label=Insert]");
  expect(list.className).toBe("floating lines");
  await type(editor, "/");
  expect(iconD(list, "Table of contents")).toBe("M3 5h10M6 10h11M6 15h8");
  await type(editor, "grid");
  expect(labelsIn(list, "[role=option]")).toStrictEqual(["Table", "Data grid"]);

  const note = editingTable("word[^1]\n\n[^1]: note");
  expect(box(note).querySelector('li[data-kind="footnote"] span.back')?.getAttribute("contenteditable")).toBe("false");

  const badColor = validate(TOOL_SCHEMAS.doc_edit.params, {
    opId: "00000000-0000-4000-8000-000000000000",
    pageId: "00000000-0000-4000-8000-000000000000",
    ops: [{ op: "format", target: { root: true }, color: "chartreuse" }],
  });
  expect(badColor).toStrictEqual({
    ok: false,
    issues: [{ path: ["ops", 0, "color"], message: `must be ${DOC_COLORS.map((color) => `"${color}"`).join(", ")} or false, not the text "chartreuse".` }],
  });
});

test("[DOC-9] [DOC-14] [DOC-76] block menu keeps class, single kind entries, inside pointerdown, alignment shortcuts, center icon, and left reset", () => {
  const editor = editing(["alpha|"]);
  press(editor, "Ctrl-/");
  const menu = query(editor.element, "[role=dialog][aria-label=Block]");

  expect(menu.className).toBe("floating lines");
  expect(menu.querySelectorAll('[aria-label="Bulleted list"]')).toHaveLength(1);
  expect(iconD(menu, "Align centre")).toBe("M3 5h14M6 10h8M4 15h12");
  expect(menu.querySelector('[aria-label="Align left"]')?.getAttribute("title")).toMatch(/^Align left \((?:Shift\+Ctrl\+|⇧⌘)L\)$/u);
  expect(menu.querySelector('[aria-label="Align centre"]')?.getAttribute("title")).toMatch(/^Align centre \((?:Shift\+Ctrl\+|⇧⌘)E\)$/u);

  menu.dispatchEvent(new Event("pointerdown", { bubbles: true }));
  expect(menu.hidden).toBe(false);

  click(editor, "Align right");
  press(editor, "Ctrl-/");
  expect(menu.querySelector('[aria-label="Align right"]')?.getAttribute("aria-pressed")).toBe("true");

  click(editor, "Align left");
  expect(editor.view.state.doc.child(0).attrs.align).toBeNull();
  expect(box(editor).querySelector("[data-align]")).toBeNull();
});

test("[DOC-15] toggles ignore non-toggle ancestors and open nested closed toggles when caret enters", () => {
  const bullet = editing(["- parent", "  child|"]);
  const parentPos = posOf(bullet, "parent");
  bullet.view.dispatch(bullet.view.state.tr.setSelection(TextSelection.create(bullet.view.state.doc, parentPos)));
  press(bullet, "Ctrl-/");
  click(bullet, "Toggle");
  expect(query(box(bullet), '[data-kind="toggle"]').dataset.open).toBe("false");
  expect(box(bullet).querySelector('[data-hidden="true"]')?.textContent).toBe("child");

  const nested = editing(["v outer", "  v inner", "    deep", "after|"]);
  query(box(nested), '[data-kind="toggle"] .arrow').click();
  expect(Array.from(box(nested).querySelectorAll<HTMLElement>('[data-kind="toggle"]'), (el) => el.dataset.open)).toStrictEqual(["true", "false"]);
  const deepPos = posOf(nested, "deep");
  nested.view.dispatch(nested.view.state.tr.setSelection(TextSelection.create(nested.view.state.doc, deepPos)));
  expect(Array.from(box(nested).querySelectorAll<HTMLElement>('[data-kind="toggle"]'), (el) => el.dataset.open)).toStrictEqual(["true", "true"]);
});

test("[DOC-26] [DOC-27] [DOC-7] block selection scopes to same cell, skips earlier blocks, handles cross-table selections, and keeps indented table depth", () => {
  const two = editing(["first", "second|"]);
  press(two, "Ctrl-Alt-1");
  expect([two.view.state.doc.child(0).attrs.kind, two.view.state.doc.child(1).attrs.kind]).toStrictEqual(["paragraph", "heading"]);

  const cross = editingTable("before\n\n| a | b |\n| --- | --- |\n| c | d |\n\nafter");
  const beforePos = posOf(cross, "before");
  const aPos = posOf(cross, "a");
  const bPos = posOf(cross, "b");
  const afterPos = posOf(cross, "after");

  cross.view.dispatch(cross.view.state.tr.setSelection(TextSelection.create(cross.view.state.doc, beforePos, aPos)));
  expect(query(cross.element, 'button[aria-label="Add a column"]').hidden).toBe(true);

  cross.view.dispatch(cross.view.state.tr.setSelection(TextSelection.create(cross.view.state.doc, aPos, bPos)));
  press(cross, "Ctrl-Alt-1");
  expect(cross.view.state.doc.resolve(aPos).parent.attrs.kind).toBe("paragraph");

  cross.view.dispatch(cross.view.state.tr.setSelection(TextSelection.create(cross.view.state.doc, aPos, afterPos)));
  press(cross, "Ctrl-Alt-1");
  expect(cross.view.state.doc.lastChild?.attrs.kind).toBe("heading");

  const indented = editingTable("- hold\n\n| a | b |\n| --- | --- |\n| c | d |");
  const tablePos = indented.view.state.doc.child(0).nodeSize;
  indented.view.dispatch(indented.view.state.tr.setNodeAttribute(tablePos, "depth", 1));
  cellsBetween(indented, ["a", "b"]);
  paste(indented, { text: "pasted" });
  expect(indented.view.state.doc.resolve(posOf(indented, "pasted")).parent.attrs.depth).toBe(1);
});

test("[DOC-27] [DOC-33] [LIVE-18] caret restores into table cell on reset, stays in loose cell beside real cell, and collapses when table merges into paragraph", () => {
  const editor = editingTable();
  caretAfter(editor, "b");
  reset(editor);
  expect(editor.view.state.selection.$head.parent.textContent).toBe("b");

  const loose = mounted();
  others(loose, (body) => {
    body.insert(0, "head");
    body.insertEmbed(4, yMap({ type: "textblock", id: "p0", kind: "paragraph" }));
    body.insertEmbed(5, yMap({ type: "table", id: "t1", header: true }));
    body.insert(6, "abcd");
    body.insertEmbed(10, yMap({ type: "textblock", id: "p1", kind: "paragraph" }));
    body.insertEmbed(11, yMap({ type: "cell", column: "c1" }));
    body.insert(12, "ef");
    body.insertEmbed(14, yMap({ type: "textblock", id: "p2", kind: "paragraph" }));
    body.insertEmbed(15, yMap({ type: "end" }));
  });
  reset(loose);
  box(loose).focus();
  const abcdPos = posOf(loose, "abcd");
  loose.view.dispatch(loose.view.state.tr.setSelection(TextSelection.create(loose.view.state.doc, abcdPos + 2)));
  others(loose, (body) => {
    body.insert(0, "XX");
  });
  expect([loose.view.state.selection.empty, loose.view.state.selection.$from.parentOffset]).toStrictEqual([true, 2]);

  const merged = editingTable("| a | b |\n| --- | --- |\n| c | d |\n\nhello");
  cellsBetween(merged, ["a", "b"]);
  others(merged, (body) => {
    body.delete(0, body.length - 6);
    body.insert(0, "world");
  });
  expect([merged.view.state.selection instanceof TextSelection, merged.view.state.doc.textContent]).toStrictEqual([true, "worldhello"]);
});

test("[PROSE-19] [LIVE-18] undo ignores remote weight during capture, adjusts joined items beside moves, and ignores empty redo", async () => {
  const remote = await pairOn([{ text: "base" }], { seed: 71, maxUpdateBytes: 250 });
  passForYjs(1000);
  writeText(remote.one, [5, "1"]);
  writeText(remote.two, [1, "x".repeat(160)]);
  await remote.doc.rest();
  passForYjs(100);
  writeText(remote.one, [remote.one.opened.view.state.doc.content.size - 1, "2"]);
  const spy = vi.spyOn(remote.one.opened.view, "dispatch");
  press(remote.one.opened, "Ctrl-z");
  await remote.doc.rest();
  expect([spy.mock.calls.filter(([tr]) => tr.docChanged).length, linesOf(remote.one)]).toStrictEqual([1, [`${"x".repeat(160)}base`]]);

  const joined = await pairOn([{ markdown: "first\n\nsecond" }], { seed: 72, maxUpdateBytes: 5000 });
  passForYjs(1000);
  writeText(joined.one, [6, "a".repeat(4000)]);
  writeText(joined.one, [joined.one.opened.view.state.doc.content.size - 1, "b".repeat(1200)]);
  await joined.doc.rest();
  const secondPos = joined.two.opened.view.state.doc.child(0).nodeSize + 1;
  joined.two.opened.view.dispatch(joined.two.opened.view.state.tr.setSelection(TextSelection.create(joined.two.opened.view.state.doc, secondPos)));
  press(joined.two.opened, "Shift-Alt-ArrowUp");
  await joined.doc.rest();
  const joinedSpy = vi.spyOn(joined.one.opened.view, "dispatch");
  press(joined.one.opened, "Ctrl-z");
  await joined.doc.rest();
  expect([joinedSpy.mock.calls.filter(([tr]) => tr.docChanged).length, linesOf(joined.one)]).toStrictEqual([2, ["second", "first"]]);

  const emptyRedo = await pairOn([{ text: "start" }], { seed: 73, maxUpdateBytes: 282 });
  passForYjs(1000);
  writeText(emptyRedo.one, [6, "a".repeat(35)]);
  writeText(emptyRedo.one, [6, "b".repeat(35)]);
  press(emptyRedo.one.opened, "Ctrl-y");
  const redoSpy = vi.spyOn(emptyRedo.one.opened.view, "dispatch");
  press(emptyRedo.one.opened, "Ctrl-z");
  await emptyRedo.doc.rest();
  expect([redoSpy.mock.calls.filter(([tr]) => tr.docChanged).length, linesOf(emptyRedo.one)]).toStrictEqual([2, ["start"]]);
});
