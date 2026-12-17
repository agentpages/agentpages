import { TextSelection } from "prosemirror-state";
import { afterEach, expect, test, vi } from "vitest";
import { linesIn } from "../support/body.ts";
import { box, editing, mounted, press, reset, type } from "../support/doc-editor.ts";
import { linesOf, pairOn, passForYjs } from "../support/doc-pair.ts";
import { caretAfter, click } from "../support/doc-caret.ts";
import { cellsBetween, editingTable } from "../support/doc-tables.ts";
import { documentWorld } from "../support/documents.ts";
import { call, failureOf } from "../support/store.ts";

const query = (root: ParentNode, selector: string): HTMLElement => {
  const node = root.querySelector(selector);
  if (node instanceof HTMLElement) return node;
  throw new Error(`Expected ${selector}`);
};

const optionLabels = (list: ParentNode): (string | null)[] =>
  Array.from(list.querySelectorAll("[role=option]"), (el) => el.getAttribute("aria-label"));

const hasTable = (doc: { childCount: number; child: (index: number) => { type: { name: string } } }): boolean =>
  Array.from({ length: doc.childCount }, (_, index) => doc.child(index).type.name).includes("table");

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("[DOC-12] [DOC-14] [DOC-76] slash menu orders small headings last, finds quote by keyword, and hides on selection or Escape", async () => {
  const editor = editing(["|"]);
  const list = query(editor.element, "[role=listbox][aria-label=Insert]");

  await type(editor, "/");
  expect(optionLabels(list).slice(-7, -4)).toStrictEqual(["Heading 4", "Heading 5", "Heading 6"]);

  await type(editor, "blockquote");
  expect(optionLabels(list)).toContain("Quote");

  const reopenSlash = async (): Promise<void> => {
    editor.view.dispatch(editor.view.state.tr.delete(1, editor.view.state.doc.content.size - 1));
    await type(editor, "/co");
    expect(list.hidden).toBe(false);
  };

  await reopenSlash();
  const inserted = editor.view.state.tr.insertText(" hello", 4);
  editor.view.dispatch(inserted.setSelection(TextSelection.create(inserted.doc, 4, 10)));
  expect(list.hidden).toBe(true);

  await reopenSlash();
  press(editor, "Escape");
  expect(list.hidden).toBe(true);
});

test("[DOC-9] [DOC-14] [DOC-76] block menu marks toggle and code states, orders headings once, renders duplicate and aria-hidden icons, and skips earlier blocks", () => {
  const editor = editing(["plain|"]);
  press(editor, "Ctrl-/");
  const menu = query(editor.element, "[role=dialog][aria-label=Block]");

  expect(query(menu, '[aria-label="Toggle"]').getAttribute("aria-pressed")).toBe("false");
  expect(query(menu, '[aria-label="Code"]').getAttribute("aria-pressed")).toBe("false");
  expect(menu.children[1]?.className).toBe("tools headings");
  expect(menu.querySelectorAll('[aria-label="Bulleted list"]')).toHaveLength(1);

  const dup = query(menu, '[aria-label="Duplicate"]');
  expect(dup.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  expect(dup.querySelector("svg path")?.getAttribute("d")).toMatch(/^M/u);

  query(menu, '[aria-label="Toggle"]').click();
  press(editor, "Ctrl-/");
  expect(query(menu, '[aria-label="Toggle"]').getAttribute("aria-pressed")).toBe("true");

  const multi = editing(["first", "|second|"]);
  press(multi, "Shift-Ctrl-e");
  expect([multi.view.state.doc.child(0).attrs.align, multi.view.state.doc.child(1).attrs.align]).toStrictEqual([null, "center"]);
});

test("[DOC-76] block handle hides when the document changes on pointer devices", async () => {
  const editor = editing(["hello|"]);
  const dom = box(editor);
  vi.spyOn(document, "elementFromPoint").mockReturnValue(dom.firstElementChild);

  dom.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientY: 10 }));
  expect(query(editor.element, ".handle").hidden).toBe(false);

  await type(editor, "!");
  expect(query(editor.element, ".handle").hidden).toBe(true);
});

test("[DOC-27] [DOC-28] [DOC-29] [DOC-30] [DOC-31] table controls style fill and trash icons, offset by scrollX, and unlisten focusout on destroy", () => {
  const fresh = mounted();
  reset(fresh);
  expect(query(fresh.element, 'button[aria-label="Row menu"]').hidden).toBe(true);
  fresh.close();
  fresh.element.remove();

  const editor = editingTable();
  const wrapper = query(editor.element, "div.table");
  const tableEl = query(editor.element, "table");
  const firstCell = query(editor.element, "td");
  wrapper.getBoundingClientRect = () => new DOMRect(10, 100, 200, 80);
  tableEl.getBoundingClientRect = () => new DOMRect(10, 100, 200, 80);
  firstCell.getBoundingClientRect = () => new DOMRect(10, 100, 100, 40);
  vi.stubGlobal("scrollX", 20);

  caretAfter(editor, "a");
  expect(query(editor.element, 'button[aria-label="Add a row"]').style.left).toBe("30px");

  click(editor, "Row menu");
  const menu = query(editor.element, '[role="menu"][aria-label="Table"]');
  expect(query(menu, '[aria-label="Fill"]').className).toBe("swatches");
  expect(query(menu, '[aria-label="Delete row"]').querySelector("svg path")?.getAttribute("d")).toMatch(/^M/u);

  box(editor).focus();
  caretAfter(editor, "a");
  const grip = query(editor.element, 'button[aria-label="Row menu"]');
  expect(grip.hidden).toBe(false);
  const dom = box(editor);
  editor.close();
  dom.blur();
  dom.dispatchEvent(new FocusEvent("focusout"));
  expect(grip.hidden).toBe(false);
});

test("[DOC-28] [DOC-29] [DOC-30] table commands hide merge and split on a single cell, show split on colspan, and remove table when last row or column is deleted", () => {
  const editor = editingTable();
  caretAfter(editor, "a");
  click(editor, "Row menu");
  const menu = query(editor.element, '[role="menu"][aria-label="Table"]');
  expect(menu.querySelector('[aria-label="Merge cells"]')).toBeNull();
  expect(menu.querySelector('[aria-label="Split cell"]')).toBeNull();

  box(editor).focus();
  cellsBetween(editor, ["a", "b"]);
  click(editor, "Row menu");
  click(editor, "Merge cells");
  click(editor, "Row menu");
  expect(menu.querySelector('[aria-label="Split cell"]')).not.toBeNull();
  editor.close();
  editor.element.remove();

  const oneRow = editingTable("| a | b |\n|---|---|\n| c | d |");
  caretAfter(oneRow, "a");
  click(oneRow, "Row menu");
  click(oneRow, "Delete row");
  click(oneRow, "Row menu");
  click(oneRow, "Delete row");
  expect(hasTable(oneRow.view.state.doc)).toBe(false);
  oneRow.close();
  oneRow.element.remove();

  const oneCol = editingTable("| a |\n|---|\n| c |");
  caretAfter(oneCol, "a");
  click(oneCol, "Column menu");
  click(oneCol, "Delete column");
  expect(hasTable(oneCol.view.state.doc)).toBe(false);
});

test("[PROSE-19] redoing a deletion after someone else moved the block deletes from the moved block", async () => {
  const pair = await pairOn([{ markdown: "first\n\nsecond\n\nthird" }], { seed: 4 });
  passForYjs(1000);
  const { doc, one, two } = pair;

  one.opened.view.dispatch(one.opened.view.state.tr.delete(4, 6));
  await doc.rest();
  passForYjs(1000);

  press(one.opened, "Ctrl-z");
  passForYjs(1000);
  await doc.rest();

  two.opened.view.dispatch(two.opened.view.state.tr.setSelection(TextSelection.create(two.opened.view.state.doc, 2)));
  press(two.opened, "Shift-Alt-ArrowDown");
  press(two.opened, "Shift-Alt-ArrowDown");
  await doc.rest();
  passForYjs(1000);

  press(one.opened, "Ctrl-y");
  passForYjs(1000);
  await doc.rest();

  const expected = ["second", "third", "fir"];
  expect([linesOf(one), linesOf(two), linesIn(await doc.stored())]).toStrictEqual([expected, expected, expected]);
});

test("[ERR-3] doc_edit refuses an invalid format link with its expected description", async () => {
  const answer = await call(documentWorld(), ["doc_edit", { ops: [{ op: "format", target: { root: true }, link: 7 }] }]);
  const message = String(failureOf(answer)?.message);
  expect(message.split("\n- ")).toContain("ops[0].link: must be an address, # and the id of a heading, or false, not 7.");
});

test("[DOC-12] [DOC-14] block menu marks numbered and task list states, and slash menu shows footnote sign and keywords", async () => {
  const block = editing(["plain|"]);
  press(block, "Ctrl-/");
  const menu = query(block.element, "[role=dialog][aria-label=Block]");
  expect(query(menu, '[aria-label="Numbered list"]').getAttribute("aria-pressed")).toBe("false");
  query(menu, '[aria-label="Task list"]').click();
  press(block, "Ctrl-/");
  expect(query(menu, '[aria-label="Task list"]').getAttribute("aria-pressed")).toBe("true");

  const slash = editing(["|"]);
  await type(slash, "/reference");
  const list = query(slash.element, "[role=listbox][aria-label=Insert]");
  expect([optionLabels(list), query(list, '[aria-label="Footnote"] .sign').textContent]).toStrictEqual([["Footnote"], "1"]);
});
