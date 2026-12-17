import { proseModel } from "@agentpages/prose";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { box, copied, editing, type Editor, mounted, paste, press, reset, selectAll } from "../support/doc-editor.ts";
import { caretAfter, click } from "../support/doc-caret.ts";
import { cellsBetween, editingTable } from "../support/doc-tables.ts";
import { writtenAs } from "../support/prose-live.ts";

const buttonOf = (editor: Editor, label: string): HTMLButtonElement => {
  const found = editor.element.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  if (found === null) throw new Error(`No button "${label}".`);
  return found;
};

const elementOf = (root: ParentNode, selector: string): HTMLElement => {
  const el = root.querySelector(selector);
  if (!(el instanceof HTMLElement)) throw new TypeError(`Missing "${selector}".`);
  return el;
};

const cellAt = (editor: Editor, index: number): HTMLTableCellElement => editor.element.querySelectorAll("td").item(index);

test("[DOC-26] [DOC-30] [DOC-31] [DOC-33] table schema renders cell attributes, copies as div.table, and isolates cell boundaries", () => {
  const editor = editing(["|"]);
  paste(editor, {
    html: '<table><tr><td colspan="2" rowspan="2" data-align="center" data-color="green">ab</td><td>x</td></tr><tr><td>y</td></tr></table>',
  });
  const styled = cellAt(editor, 0);
  const plain = cellAt(editor, 1);

  expect(styled.getAttribute("colspan")).toBe("2");
  expect(styled.getAttribute("rowspan")).toBe("2");
  expect(styled.dataset.color).toBe("green");
  expect(styled.dataset.align).toBe("center");
  expect(plain.getAttribute("colspan")).toBeNull();
  expect(plain.getAttribute("rowspan")).toBeNull();
  expect(plain.dataset.color).toBeUndefined();
  expect(plain.dataset.align).toBeUndefined();

  selectAll(editor);
  const html = copied(editor);
  expect(html).toContain('<div class="table"');
  expect(html).toContain("<table><tbody>");

  const isolated = editingTable("top\n\n| a | b |\n|---|---|\n| c | d |\n\nafter");
  caretAfter(isolated, "a");
  press(isolated, "ArrowLeft");
  press(isolated, "Backspace");
  caretAfter(isolated, "b");
  press(isolated, "ArrowLeft");
  press(isolated, "Backspace");
  caretAfter(isolated, "after");
  for (let step = 0; step < 5; step += 1) press(isolated, "ArrowLeft");
  press(isolated, "Backspace");
  expect(isolated.view.state.doc.child(0).textContent).toBe("top");
  expect(isolated.view.state.doc.child(1).child(0).child(0).textContent).toBe("a");
  expect(isolated.view.state.doc.child(1).child(0).child(1).textContent).toBe("b");
  expect(isolated.view.state.doc.child(2).textContent).toBe("after");
});

test("[DOC-29] [DOC-30] [DOC-31] table menus show active fill and align states, clear alignment to left, and hide header toggle off row 0", () => {
  const editor = editingTable();
  caretAfter(editor, "c");
  click(editor, "Row menu");
  const menu = elementOf(editor.element, '[role="menu"][aria-label="Table"]');

  expect(menu.className).toBe("floating lines table-menu");
  expect(menu.querySelector('[aria-label="Fill"] small')?.textContent).toBe("Fill");
  expect(menu.querySelector('[aria-label="Plain first row"]')).toBeNull();
  expect(menu.querySelector('[aria-label="Align"]')).toBeNull();
  expect(menu.textContent).not.toContain("Stryker");
  expect(buttonOf(editor, "No fill").textContent).toBe("");
  expect(buttonOf(editor, "No fill").getAttribute("aria-pressed")).toBe("true");
  expect(buttonOf(editor, "Green fill").getAttribute("aria-pressed")).toBe("false");

  box(editor).focus();
  caretAfter(editor, "c");
  click(editor, "Column menu");
  const alignGroup = elementOf(menu, '[role="group"][aria-label="Align"]');
  expect(alignGroup.className).toBe("swatches");
  expect(alignGroup.querySelector("small")?.textContent).toBe("Align");
  expect(buttonOf(editor, "Align left").getAttribute("aria-pressed")).toBe("true");
  expect(buttonOf(editor, "Align centre").getAttribute("aria-pressed")).toBe("false");
  click(editor, "Align centre");
  expect(editor.view.state.doc.firstChild?.child(0).child(0).attrs.align).toBe("center");

  click(editor, "Column menu");
  expect(buttonOf(editor, "Align centre").getAttribute("aria-pressed")).toBe("true");
  click(editor, "Align left");
  expect(editor.view.state.doc.firstChild?.child(0).child(0).attrs.align).toBeNull();
});

test("[DOC-27] [DOC-28] table menu closes on outside click or Escape, grips prevent mousedown, and close removes controls", () => {
  const unfocused = editing(["hello"]);
  expect(buttonOf(unfocused, "Row menu").hidden).toBe(true);

  const editor = editingTable();
  caretAfter(editor, "a");
  const down = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
  buttonOf(editor, "Row menu").dispatchEvent(down);
  expect(down.defaultPrevented).toBe(true);

  click(editor, "Row menu");
  const menu = elementOf(editor.element, '[role="menu"][aria-label="Table"]');
  expect(menu.hidden).toBe(false);
  document.body.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
  expect(menu.hidden).toBe(true);

  box(editor).focus();
  caretAfter(editor, "a");
  click(editor, "Column menu");
  buttonOf(editor, "Column menu").dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
  expect(menu.hidden).toBe(false);
  menu.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  expect(menu.hidden).toBe(true);
  expect(document.activeElement).toBe(box(editor));

  const grip = buttonOf(editor, "Row menu");
  expect(grip.className).toBe("table-grip row");
  expect(buttonOf(editor, "Column menu").className).toBe("table-grip col");
  expect(grip.querySelector("svg")).not.toBeNull();
  const dom = box(editor);
  editor.view.destroy();
  expect(editor.element.querySelector('[role="menu"][aria-label="Table"]')).toBeNull();
  expect(editor.element.querySelectorAll(".table-grip, .table-add")).toHaveLength(0);
  dom.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
  expect(grip.isConnected).toBe(false);
});

test("[DOC-27] table grips position relative to table rect and shift right of a visible block handle", () => {
  const editor = editingTable();
  const wrapper = elementOf(editor.element, "div.table");
  const tableEl = elementOf(editor.element, "table");
  const handle = elementOf(editor.element, ".handle");
  const cell = cellAt(editor, 0);

  wrapper.getBoundingClientRect = () => new DOMRect(10, 100, 200, 80);
  tableEl.getBoundingClientRect = () => new DOMRect(10, 100, 300, 80);
  cell.getBoundingClientRect = () => new DOMRect(10, 100, 100, 40);
  handle.hidden = false;

  handle.getBoundingClientRect = () => new DOMRect(0, 105, 20, 20);
  caretAfter(editor, "a");
  expect(buttonOf(editor, "Column menu").style.top).toBe("87px");
  expect(buttonOf(editor, "Column menu").style.left).toBe("49px");
  expect(buttonOf(editor, "Row menu").style.left).toBe("22px");
  expect(buttonOf(editor, "Add a column").style.left).toBe("214px");
  expect(buttonOf(editor, "Add a column").style.height).toBe("80px");
  expect(buttonOf(editor, "Add a row").style.width).toBe("200px");

  for (const rect of [new DOMRect(0, 89, 20, 20), new DOMRect(0, 131, 20, 20), new DOMRect(0, 105, 11, 20)]) {
    handle.getBoundingClientRect = () => rect;
    wrapper.dispatchEvent(new Event("scroll"));
    expect(buttonOf(editor, "Row menu").style.left).toBe("11px");
  }
});

test("[DOC-32] column border hover, preview, span division, and read-only or secondary-button guards work during resize", () => {
  const editor = editingTable("| x |\n|---|\n| y |\n\n| a | b |\n|---|---|\n| c | d |");
  cellsBetween(editor, ["a", "b"]);
  click(editor, "Row menu");
  click(editor, "Merge cells");

  const merged = cellAt(editor, 2);
  const cellC = cellAt(editor, 3);
  const tableEl = editor.element.querySelectorAll("table").item(1);
  merged.getBoundingClientRect = () => new DOMRect(0, 0, 240, 20);
  cellC.getBoundingClientRect = () => new DOMRect(0, 20, 120, 20);

  cellC.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: 114 }));
  expect(box(editor).classList.contains("on-border")).toBe(false);
  cellC.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: 115 }));
  expect(box(editor).classList.contains("on-border")).toBe(true);

  const rightClick = new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 2, clientX: 120 });
  cellC.dispatchEvent(rightClick);
  expect(rightClick.defaultPrevented).toBe(false);
  expect(box(editor).classList.contains("resizing")).toBe(false);

  const start = new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0, clientX: 120 });
  cellC.dispatchEvent(start);
  expect(start.defaultPrevented).toBe(true);
  expect(box(editor).classList.contains("resizing")).toBe(true);

  window.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: 150 }));
  expect(tableEl.classList.contains("sized")).toBe(true);
  expect(tableEl.style.width).toBe("270px");
  expect([...tableEl.querySelectorAll<HTMLTableColElement>("col")].map((col) => col.style.width)).toStrictEqual(["150px", "120px"]);
  window.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, clientX: 150 }));
  expect(box(editor).classList.contains("resizing")).toBe(false);
  expect(editor.view.state.doc.child(1).child(1).child(0).attrs.width).toBe(150);

  const reader = mounted({ access: "read" });
  Y.applyUpdate(reader.stored, proseModel.state(writtenAs("| a | b |\n|---|---|\n| c | d |")));
  reset(reader);
  const readCell = cellAt(reader, 0);
  readCell.getBoundingClientRect = () => new DOMRect(0, 0, 100, 20);
  readCell.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: 100 }));
  expect(box(reader).classList.contains("on-border")).toBe(false);
  readCell.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0, clientX: 100 }));
  expect(box(reader).classList.contains("resizing")).toBe(false);
});
