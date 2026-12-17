import { afterEach, expect, test, vi } from "vitest";
import { box, editing, paste, press, type } from "../support/doc-editor.ts";
import { caretAfter, click, posOf } from "../support/doc-caret.ts";
import { cellsBetween, editingTable } from "../support/doc-tables.ts";

const elementIn = (root: ParentNode, selector: string): HTMLElement => {
  const el = root.querySelector(selector);
  if (!(el instanceof HTMLElement)) throw new TypeError(`No element for ${selector}`);
  return el;
};

const pathOf = (root: ParentNode, label: string): string | null =>
  root.querySelector(`[aria-label="${label}"] svg path`)?.getAttribute("d") ?? null;

const cellPosOf = (editor: ReturnType<typeof editing>, text: string): number =>
  editor.view.state.doc.resolve(posOf(editor, text)).before(3);

const stubBox = (el: HTMLElement, rect: DOMRect): void => {
  el.getBoundingClientRect = () => rect;
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("[DOC-12] [DOC-14] [DOC-19] slash menu lists small headings once, renders table and divider icons, and matches divider by keyword", async () => {
  const editor = editing(["|"]);
  const list = elementIn(editor.element, "[role=listbox][aria-label=Insert]");

  await type(editor, "/");
  expect(list.querySelectorAll('[aria-label="Heading 4"]')).toHaveLength(1);
  expect(pathOf(list, "Table")).toBe("M3 4h14v12H3zM3 8h14M3 12h14M8 4v12");
  expect(pathOf(list, "Divider")).toBe("M3 10h14");

  await type(editor, "rule");
  const matched = Array.from(list.querySelectorAll("[role=option]"), (el) => el.getAttribute("aria-label"));
  expect(matched).toStrictEqual(["Divider"]);
});

test("[DOC-14] [DOC-9] [DOC-76] block handle and block menu render active states, shortcut hints, and list or alignment icons", () => {
  const editor = editing(["plain|"]);
  const handle = elementIn(editor.element, ".handle");

  expect(handle.querySelector("svg path")?.getAttribute("d")).toBe("M8 5h.01M12 5h.01M8 10h.01M12 10h.01M8 15h.01M12 15h.01");
  expect(handle.title).toMatch(/^Block menu \((?:Ctrl\+|⌘)\/\)$/u);

  press(editor, "Ctrl-/");
  const menu = elementIn(editor.element, "[role=dialog][aria-label=Block]");

  expect(menu.querySelector('[aria-label="Text"]')?.getAttribute("aria-pressed")).toBe("true");
  expect(menu.querySelector('[aria-label="Numbered list"] kbd')?.textContent).toMatch(/^(?:Shift\+Ctrl\+|⇧⌘)7$/u);
  expect(pathOf(menu, "Bulleted list")).toBe("M8 5h9M8 10h9M8 15h9M3.5 5h.01M3.5 10h.01M3.5 15h.01");
  expect(pathOf(menu, "Task list")).toBe("M4 4h12v12H4zM7 10l2.3 2.3L13.5 7.5");
  expect(pathOf(menu, "Align right")).toBe("M3 5h14M9 10h8M6 15h11");

  click(editor, "Numbered list");
  press(editor, "Ctrl-/");
  expect(menu.querySelector('[aria-label="Numbered list"]')?.getAttribute("aria-pressed")).toBe("true");
});

test("[DOC-27] [DOC-32] [DOC-26] table controls offset top by scrollY, table view ignores spanned cell widths, and reuses its wrapper on update", () => {
  const editor = editingTable();
  const wrapper = elementIn(editor.element, "div.table");
  stubBox(wrapper, new DOMRect(10, 100, 200, 80));
  stubBox(elementIn(editor.element, "table"), new DOMRect(10, 100, 200, 80));
  stubBox(elementIn(editor.element, "td"), new DOMRect(10, 100, 100, 40));
  vi.stubGlobal("scrollY", 30);

  caretAfter(editor, "a");
  expect(elementIn(editor.element, 'button[aria-label="Add a column"]').style.top).toBe("130px");

  click(editor, "Row menu");
  click(editor, "Plain first row");
  expect(elementIn(editor.element, "div.table")).toBe(wrapper);

  cellsBetween(editor, ["a", "b"]);
  click(editor, "Row menu");
  click(editor, "Merge cells");
  const mergedPos = cellPosOf(editor, "a");
  const singlePos = cellPosOf(editor, "c");
  const sized = editor.view.state.tr.setNodeAttribute(mergedPos, "width", 300).setNodeAttribute(singlePos, "width", 120);
  editor.view.dispatch(sized);
  expect(editor.view.state.doc.nodeAt(mergedPos)?.attrs).toMatchObject({ colspan: 2, width: 300 });
  expect(elementIn(editor.element, "colgroup col").style.width).toBe("120px");
});

test("[DOC-15] [DOC-20] closed toggle hides consecutive children and pasting nav contents creates a contents block", () => {
  const toggled = editing(["v Group", "  first", "  second", "after|"]);
  const hiddenTexts = Array.from(box(toggled).querySelectorAll('[data-hidden="true"]'), (el) => el.textContent);
  expect(hiddenTexts).toStrictEqual(["first", "second"]);

  const pasted = editing(["|"]);
  paste(pasted, { html: '<nav data-kind="contents"></nav>' });
  const names = pasted.view.state.doc.children.map((node) => node.type.name);
  expect(names).toContain("contents");
});
