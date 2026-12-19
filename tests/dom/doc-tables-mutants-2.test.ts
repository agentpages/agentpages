import { runsIn } from "@agentpages/prose";
import { NodeSelection, TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { box, editing, type Editor, others, press, reset } from "../support/doc-editor.ts";
import { caretAfter, click, posOf } from "../support/doc-caret.ts";
import { cellsBetween, editingTable } from "../support/doc-tables.ts";
import { markerOf } from "../support/prose-live.ts";

const dragBorder = (cell: Element, { from, to }: { from: number; to: number }): void => {
  cell.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0, clientX: from }));
  window.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: to }));
  window.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, clientX: to }));
};

const tdOf = (editor: Editor, text: string): HTMLTableCellElement => {
  const found = [...editor.element.querySelectorAll("td")].find((cell) => cell.textContent === text);
  if (found === undefined) throw new Error(`No cell "${text}".`);
  return found;
};

const tableElOf = (editor: Editor): HTMLTableElement => {
  const found = editor.element.querySelector("table");
  if (found === null) throw new Error("No table element.");
  return found;
};

const colWidthsOf = (editor: Editor): string[] => [...editor.element.querySelectorAll<HTMLTableColElement>("colgroup col")].map((col) => col.style.width);

const peerOf = (editor: Editor): Editor => {
  const peer = editing([]);
  Y.applyUpdate(peer.stored, Y.encodeStateAsUpdate(editor.stored));
  reset(peer);
  box(peer).focus();
  return peer;
};

const deleteTable = (editor: Editor): void => {
  others(editor, (text) => {
    const start = runsIn(text).findIndex(({ marker }) => marker?.get("type") === "table");
    text.delete(start, text.length - start);
  });
};

test("[DOC-32] [DOC-33] dragging a column border resizes unmerged columns, clamps bounds, skips merged cells, and renders colgroup widths", () => {
  const editor = editingTable("top\n\n| a | b |\n|---|---|\n| c | d |");
  cellsBetween(editor, ["a", "b"]);
  click(editor, "Row menu");
  click(editor, "Merge cells");

  const tableEl = tableElOf(editor);
  expect(colWidthsOf(editor)).toStrictEqual(["", ""]);
  expect(tableEl.classList.contains("sized")).toBe(false);

  dragBorder(tdOf(editor, "c"), { from: 0, to: 200 });
  const tableNode = editor.view.state.doc.child(1);
  expect(tableNode.child(0).child(0).attrs.width).toBeNull();
  expect(tableNode.child(1).child(0).attrs.width).toBe(200);
  expect(tableNode.child(1).child(1).attrs.width).toBe(40);
  expect(tableEl.style.width).toBe("240px");
  expect(colWidthsOf(editor)).toStrictEqual(["200px", "40px"]);

  dragBorder(tdOf(editor, "c"), { from: 0, to: 2000 });
  expect(editor.view.state.doc.child(1).child(1).child(0).attrs.width).toBe(1200);

  const beforeDoc = editor.view.state.doc;
  const plain = editingTable();
  dragBorder(tdOf(plain, "a"), { from: 0, to: 200 });
  const beforePlain = plain.view.state.doc;
  const cellA = tdOf(plain, "a");
  const cellB = tdOf(plain, "b");
  cellA.getBoundingClientRect = () => new DOMRect(0, 0, 200, 20);
  cellB.getBoundingClientRect = () => new DOMRect(200, 0, 40, 20);
  dragBorder(cellA, { from: 200, to: 200 });
  expect(plain.view.state.doc).toBe(beforePlain);
  expect(beforeDoc.childCount).toBe(2);
});

test("[DOC-32] TableView renders default column widths for unsized columns and clears width when undone", () => {
  const editor = editingTable();
  const cellPos = editor.view.state.doc.resolve(posOf(editor, "a")).before(3);
  editor.view.dispatch(editor.view.state.tr.setNodeAttribute(cellPos, "width", 200));
  const tableEl = tableElOf(editor);
  expect(tableEl.style.width).toBe("360px");
  expect(colWidthsOf(editor)).toStrictEqual(["200px", "160px"]);

  const fresh = editingTable();
  dragBorder(tdOf(fresh, "a"), { from: 0, to: 200 });
  expect(tableElOf(fresh).style.width).toBe("240px");
  press(fresh, "Ctrl-z");
  expect(tableElOf(fresh).style.width).toBe("");
});

test("[DOC-32] [DOC-26] TableView ignores attribute mutations outside tbody, observes childList and tbody attributes, and yields on table removal", async () => {
  const editor = editingTable();
  const tableEl = tableElOf(editor);
  expect(Object.hasOwn(tableEl.dataset, "header")).toBe(true);
  caretAfter(editor, "a");
  click(editor, "Row menu");
  click(editor, "Plain first row");
  expect(Object.hasOwn(tableElOf(editor).dataset, "header")).toBe(false);

  const liveTable = tableElOf(editor);
  liveTable.style.width = "300px";
  await new Promise((resolve) => { setTimeout(resolve, 0); });
  expect(tableElOf(editor)).toBe(liveTable);
  expect(tableElOf(editor).style.width).toBe("300px");

  tdOf(editor, "a").dataset.align = "right";
  await new Promise((resolve) => { setTimeout(resolve, 0); });
  expect(tdOf(editor, "a").dataset.align).toBeUndefined();

  tableElOf(editor).prepend(document.createElement("thead"));
  await new Promise((resolve) => { setTimeout(resolve, 0); });
  expect(tableElOf(editor).querySelector("thead")).toBeNull();
});

test("[DOC-32] resizing a table ignores removed tables and columns added during the drag", () => {
  const remote = editingTable("top\n\n| a | b |\n|---|---|\n| c | d |");
  tdOf(remote, "a").dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0, clientX: 0 }));
  deleteTable(remote);
  window.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, clientX: 100 }));
  expect(remote.element.querySelector("div.table")).toBeNull();

  const grown = editingTable();
  const peer = peerOf(grown);
  tdOf(grown, "a").dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0, clientX: 0 }));
  caretAfter(peer, "b");
  click(peer, "Add a column");
  peer.flush();
  for (const { update } of peer.sent) grown.follower().merge(update);
  window.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, clientX: 100 }));
  expect(grown.view.state.doc.firstChild?.child(0).child(2).attrs.width).toBeNull();
});

test("[DOC-33] selecting from a cell to outside text or selecting a last cell as a node does not throw", () => {
  const editor = editingTable("| a | b |\n|---|---|\n| c | d |\n\nafter");
  const { doc } = editor.view.state;
  editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(doc, posOf(editor, "a"), posOf(editor, "after") + 2)));
  expect(editor.view.state.selection).toBeInstanceOf(TextSelection);

  const cellPos = doc.resolve(posOf(editor, "b")).before(3);
  editor.view.dispatch(editor.view.state.tr.setSelection(NodeSelection.create(doc, cellPos)));
  expect(editor.view.state.selection).toBeInstanceOf(NodeSelection);
});

test("[DOC-33] selected cells stay selected across even remote edits and collapse on uneven edits", () => {
  const even = editingTable("top\n\n| a | b |\n|---|---|\n| c | d |");
  cellsBetween(even, ["c", "d"]);
  expect(even.view.state.selection.toJSON()).toMatchObject({ type: "cell" });
  others(even, (text) => { text.insert(1, "!"); });
  expect(even.view.state.selection.toJSON()).toMatchObject({ type: "cell" });

  const preUneven = editingTable("| a | b |\n|---|---|\n| c | d |\n| e | f |");
  others(preUneven, (text) => { text.insertEmbed(runsIn(text).findIndex(({ marker }) => marker?.get("type") === "cell"), markerOf({ type: "cell", column: "new" })); });
  cellsBetween(preUneven, ["c", "d"]);
  preUneven.view.dispatch(preUneven.view.state.tr);
  expect(preUneven.view.state.selection).toBeInstanceOf(TextSelection);
});

test("[DOC-33] selected cells collapse when another person deletes the table or the selected column", () => {
  const deleted = editingTable("top\n\n| a | b |\n|---|---|\n| c | d |");
  cellsBetween(deleted, ["c", "d"]);
  deleteTable(deleted);
  expect(deleted.view.state.selection).toBeInstanceOf(TextSelection);

  const replaced = editingTable();
  cellsBetween(replaced, ["c", "d"]);
  others(replaced, (text) => { text.delete(0, text.length); });
  expect(replaced.view.state.selection).toBeInstanceOf(TextSelection);

  const shrunk = editingTable("| a | b |\n|---|---|\n| c | d |");
  const peer = peerOf(shrunk);
  cellsBetween(shrunk, ["c", "d"]);
  caretAfter(peer, "d");
  click(peer, "Column menu");
  click(peer, "Delete column");
  peer.flush();
  for (const { update } of peer.sent) shrunk.follower().merge(update);
  expect(shrunk.view.state.selection).toBeInstanceOf(TextSelection);
});
