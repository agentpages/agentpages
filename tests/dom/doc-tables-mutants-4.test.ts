import { TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { runsIn } from "@agentpages/prose";
import * as Y from "yjs";
import { box, type Editor, mounted, others, press } from "../support/doc-editor.ts";
import { caretAfter, click, posOf } from "../support/doc-caret.ts";
import { cellsBetween, editingTable } from "../support/doc-tables.ts";

const buttonOf = (editor: Editor, label: string): HTMLButtonElement => {
  const found = editor.element.querySelector(`button[aria-label="${label}"]`);
  if (found instanceof HTMLButtonElement) return found;
  throw new TypeError(`Missing button "${label}".`);
};

const elementOf = (root: ParentNode, selector: string): HTMLElement => {
  const found = root.querySelector(selector);
  if (found instanceof HTMLElement) return found;
  throw new TypeError(`Missing "${selector}".`);
};

const iconPathOf = (button: HTMLButtonElement): string | null => button.querySelector("svg path")?.getAttribute("d") ?? null;

const setRect = (el: Element, rect: DOMRect): void => {
  el.getBoundingClientRect = () => rect;
};

const stubMissingFirstNodeDOM = (editor: Editor): (() => void) => {
  const orig = editor.view.nodeDOM.bind(editor.view);
  editor.view.nodeDOM = (pos) => (pos === 0 ? null : orig(pos));
  return () => {
    editor.view.nodeDOM = orig;
  };
};

const replaceTableWithText = (text: Y.Text, replacement: string): void => {
  const run = runsIn(text).find(({ marker }) => marker?.get("type") === "table");
  if (run === undefined) throw new Error("Missing table marker.");
  text.delete(run.start, text.length - run.start);
  text.insert(run.start, replacement);
};

test("[DOC-27] [DOC-29] [DOC-30] [DOC-31] table controls start hidden, render icons and classes, and hide header toggle in column menu", () => {
  const fresh = mounted("write");
  fresh.follower().reset(Y.encodeStateAsUpdate(fresh.stored));
  expect(buttonOf(fresh, "Row menu").hidden).toBe(true);
  expect(buttonOf(fresh, "Add a row").hidden).toBe(true);

  const editor = editingTable();
  expect(iconPathOf(buttonOf(editor, "Row menu"))).toMatch(/^M/u);
  expect(iconPathOf(buttonOf(editor, "Add a row"))).toMatch(/^M/u);
  expect(buttonOf(editor, "Add a row").className).toBe("table-add row");
  expect(buttonOf(editor, "Add a column").className).toBe("table-add col");

  caretAfter(editor, "a");
  click(editor, "Column menu");
  const menu = elementOf(editor.element, '[role="menu"][aria-label="Table"]');
  expect(document.activeElement).toBe(buttonOf(editor, "Insert column left"));
  expect(menu.querySelector('[aria-label="Plain first row"]')).toBeNull();
  expect(menu.querySelector('[aria-label="Header row"]')).toBeNull();
  expect(elementOf(menu, '[aria-label="Fill"]').getAttribute("role")).toBe("group");
  expect(buttonOf(editor, "No fill").dataset.highlight).toBeUndefined();
  expect(buttonOf(editor, "Green fill").dataset.highlight).toBe("green");
  expect(iconPathOf(buttonOf(editor, "Align left"))).toMatch(/^M/u);

  const outside = editingTable("top\n\n| a | b |\n|---|---|\n| c | d |");
  caretAfter(outside, "top");
  buttonOf(outside, "Row menu").click();
  expect(elementOf(outside.element, '[role="menu"][aria-label="Table"]').hidden).toBe(true);
});

test("[DOC-27] table controls position add-row bar and follow window resize and scroll", () => {
  const editor = editingTable();
  const [wrapper, tableEl] = [elementOf(editor.element, "div.table"), elementOf(editor.element, "table")];
  setRect(wrapper, new DOMRect(10, 100, 200, 80));
  setRect(tableEl, new DOMRect(10, 100, 300, 80));
  setRect(editor.element.querySelectorAll("td").item(0), new DOMRect(10, 100, 100, 40));
  caretAfter(editor, "a");
  expect(buttonOf(editor, "Add a row").style.top).toBe("184px");
  expect(buttonOf(editor, "Add a row").style.left).toBe("10px");

  setRect(tableEl, new DOMRect(10, 120, 300, 80));
  window.dispatchEvent(new Event("resize"));
  expect(buttonOf(editor, "Add a row").style.top).toBe("204px");

  setRect(tableEl, new DOMRect(10, 140, 300, 80));
  window.dispatchEvent(new Event("scroll"));
  expect(buttonOf(editor, "Add a row").style.top).toBe("224px");
});

test("[DOC-27] [DOC-28] table controls guard missing nodeDOM and unlisten window resize and capture scroll on destroy", () => {
  const editor = editingTable();
  caretAfter(editor, "a");
  const grip = buttonOf(editor, "Row menu");
  const restore = stubMissingFirstNodeDOM(editor);
  window.dispatchEvent(new Event("resize"));
  expect(grip.hidden).toBe(true);

  restore();
  window.dispatchEvent(new Event("resize"));
  expect(grip.hidden).toBe(false);

  const dom = box(editor);
  editor.view.destroy();
  dom.blur();
  expect(grip.hidden).toBe(false);
  window.dispatchEvent(new Event("resize"));
  expect(grip.hidden).toBe(false);
  const child = document.createElement("div");
  dom.append(child);
  child.dispatchEvent(new Event("scroll"));
  expect(grip.hidden).toBe(false);
});

test("[DOC-32] dragging a column border stops listening to mousemove after mouseup", () => {
  const editor = editingTable();
  const tableEl = elementOf(editor.element, "table");
  const cellA = editor.element.querySelectorAll("td").item(0);
  const cellB = editor.element.querySelectorAll("td").item(1);
  cellA.getBoundingClientRect = () => new DOMRect(0, 0, 120, 20);
  cellB.getBoundingClientRect = () => new DOMRect(120, 0, 120, 20);

  cellA.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0, clientX: 120 }));
  window.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: 150 }));
  window.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, clientX: 150 }));
  expect(tableEl.style.width).toBe("270px");

  window.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: 400 }));
  expect(tableEl.style.width).toBe("270px");
});

test("[DOC-26] [DOC-33] table and cell isolate boundaries, collapse selection when table markers vanish, and hide controls across tables", () => {
  const editor = editingTable("top\n\n| a | b |\n|---|---|\n| c | d |");
  expect(editor.view.state.schema.nodes.table?.spec.isolating).toBe(true);
  expect(editor.view.state.schema.nodes.cell?.spec.isolating).toBe(true);

  const { doc } = editor.view.state;
  editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(doc, posOf(editor, "b"))));
  press(editor, "Backspace");
  expect(editor.view.state.doc.child(1).child(0).childCount).toBe(2);

  editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(editor.view.state.doc, posOf(editor, "top"), posOf(editor, "a"))));
  expect(buttonOf(editor, "Row menu").hidden).toBe(true);

  cellsBetween(editor, ["c", "d"]);
  others(editor, (text) => {
    replaceTableWithText(text, "replaced");
  });
  expect(editor.view.state.selection).toBeInstanceOf(TextSelection);
  expect(editor.view.state.doc.textContent).toBe("topreplaced");

  const two = editingTable("| a | b |\n|---|---|\n| c | d |\n\n| e | f |\n|---|---|\n| g | h |");
  two.view.dispatch(two.view.state.tr.setSelection(TextSelection.create(two.view.state.doc, posOf(two, "a"), posOf(two, "e"))));
  expect(buttonOf(two, "Row menu").hidden).toBe(true);
});
