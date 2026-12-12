import { proseModel, runsIn } from "@agentpages/prose";
import { TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { answered, box, editing, type Editor, others, paste, press, reset, type } from "../support/doc-editor.ts";
import { markerOf, readText, writtenAs } from "../support/prose-live.ts";

const TABLE = "| a | b |\n|---|---|\n| c | d |";

/** An editor of a document that an agent wrote as Markdown. */
const editingTable = (markdown = TABLE): Editor => {
  const editor = editing([]);
  Y.applyUpdate(editor.stored, proseModel.state(writtenAs(markdown)));
  reset(editor);
  box(editor).focus();
  return editor;
};

/** Where some words are. */
const posOf = ({ view }: Editor, words: string): number => {
  let found = -1;
  view.state.doc.descendants((node, pos) => {
    if (found === -1 && node.isText && node.text?.includes(words) === true) found = pos + node.text.indexOf(words);
  });
  return found;
};

const caretAfter = (editor: Editor, words: string): void => {
  const pos = posOf(editor, words) + words.length;
  editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(editor.view.state.doc, pos)));
};

const cellsBetween = (editor: Editor, [first, last]: [string, string]): void => {
  const { doc } = editor.view.state;
  editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(doc, posOf(editor, first), posOf(editor, last) + last.length)));
};

/** The document as the Store would have it, read by an agent. */
const readBack = async (editor: Editor): Promise<string> => {
  editor.flush();
  for (const { update } of editor.sent) Y.applyUpdate(editor.stored, update);
  await answered(editor);
  return readText({ session: "s", parts: [Y.encodeStateAsUpdate(editor.stored)] }).replace(/^@root.*\n/u, "").replaceAll(/^@\w+ [0-9a-f]{8}(?:\n| )/gmu, "");
};

/** Puts the caret after some words, and chooses from a menu of the table. */
const choose = (editor: Editor, { after, names }: { after: string; names: string[] }): void => {
  caretAfter(editor, after);
  for (const name of names) click(editor, name);
};

const click = ({ element }: Editor, name: string): void => {
  const found = [...element.ownerDocument.querySelectorAll("button")].find((button) => button.getAttribute("aria-label") === name && button.closest("[hidden]") === null);
  if (found === undefined) throw new Error(`There is no button "${name}".`);
  found.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
  found.click();
};

test("[DOC-26] [DOC-35] a person types in a cell, and an agent reads it in its place", async () => {
  const editor = editingTable();
  caretAfter(editor, "c");
  await type(editor, "x");

  expect(await readBack(editor)).toBe("| a | b |\n|---|---|\n| cx | d |");
});

test("[DOC-26] Tab and Shift-Tab go from cell to cell, and Tab in the last cell adds a row", async () => {
  const editor = editingTable();
  caretAfter(editor, "a");
  press(editor, "Tab");
  await type(editor, "1");
  press(editor, "Shift-Tab");
  await type(editor, "2");
  caretAfter(editor, "d");
  press(editor, "Tab");
  await type(editor, "e");

  expect(await readBack(editor)).toBe("| 2a | 1b |\n|---|---|\n| c | d |\n| e |  |");
});

test("[DOC-27] [DOC-28] the menus of a row and a column add and remove them", async () => {
  const editor = editingTable();
  choose(editor, { after: "a", names: ["Row menu", "Insert row below", "Column menu", "Insert column right"] });
  const added = await readBack(editor);
  caretAfter(editor, "c");
  click(editor, "Row menu");
  click(editor, "Delete row");
  click(editor, "Column menu");
  click(editor, "Delete column");

  expect(added).toBe("| a |  | b |\n|---|---|---|\n|  |  |  |\n| c |  | d |");
  expect(await readBack(editor)).toBe("|  | b |\n|---|---|\n|  |  |");
});

test("[DOC-27] [DOC-28] the bars at the edges add a column and a row at the end", async () => {
  const editor = editingTable();
  caretAfter(editor, "d");
  click(editor, "Add a column");
  click(editor, "Add a row");

  expect(await readBack(editor)).toBe("| a | b |  |\n|---|---|---|\n| c | d |  |\n|  |  |  |");
});

test("[DOC-29] [DOC-30] [DOC-31] the header row, the alignment of a column and the fill of cells", async () => {
  const editor = editingTable();
  choose(editor, { after: "a", names: ["Row menu", "Plain first row"] });
  caretAfter(editor, "b");
  click(editor, "Column menu");
  click(editor, "Align centre");
  caretAfter(editor, "c");
  click(editor, "Row menu");
  click(editor, "Green fill");

  expect(await readBack(editor)).toBe("(row 2: color=green)\n|  |  |\n|---|:-:|\n| a | b |\n| c | d |");
});

test("[DOC-33] selected cells are merged into one with the words of all, and split again", async () => {
  const editor = editingTable();
  cellsBetween(editor, ["a", "c"]);
  click(editor, "Row menu");
  click(editor, "Merge cells");
  const merged = await readBack(editor);
  caretAfter(editor, "a");
  click(editor, "Row menu");
  click(editor, "Split cell");

  expect(merged).toBe("(row 1 col 1: rowspan=2)\n| a<br><br>c | b |\n|---|---|\n|  | d |");
  expect(await readBack(editor)).toBe("| a<br><br>c | b |\n|---|---|\n|  | d |");
});

test("[DOC-26] a table copied from a web page or a spreadsheet is pasted as one", async () => {
  const [page, sheet] = [editing(["x", "|"]), editing(["|"])];
  paste(page, { html: "<table><thead><tr><th>Name</th><th>Age</th></tr></thead><tbody><tr><td><p>Ann</p></td><td style='text-align: right'>31</td></tr></tbody></table>" });
  paste(sheet, { text: "q\tr\ns\tt\n" });

  expect(await readBack(page)).toBe("x\n(row 2 col 2: align=right)\n| Name | Age |\n|---|---|\n| Ann | 31 |");
  expect(await readBack(sheet)).toBe("| q | r |\n|---|---|\n| s | t |");
});

test("[DOC-26] a slash makes a table", async () => {
  const editor = editing(["|"]);
  await type(editor, "/table");
  press(editor, "Enter");
  await type(editor, "h");

  expect(await readBack(editor)).toBe("| h |  |  |\n|---|---|---|\n|  |  |  |\n|  |  |  |");
});

test("[DOC-34] a person makes a list in a cell as anywhere else, and an agent reads it there", async () => {
  const editor = editingTable();
  caretAfter(editor, "d");
  press(editor, "Enter");
  await type(editor, "- one");
  press(editor, "Enter");
  await type(editor, "two");

  expect(await readBack(editor)).toBe("| a | b |\n|---|---|\n| c | d<br>- one<br>- two |");
});

test("[DOC-33] typing over selected cells empties them and writes where the selection ends", async () => {
  const editor = editingTable();
  cellsBetween(editor, ["a", "d"]);
  const { view } = editor;
  view.someProp("handleTextInput", (handle) => handle(view, view.state.selection.from, view.state.selection.to, "x", () => view.state.tr));

  expect(await readBack(editor)).toBe("|  |  |\n|---|---|\n|  | x |");
});

test("[DOC-33] selected cells become the caret where they end while another person's change leaves their table uneven", () => {
  const editor = editingTable("| a | b |\n|---|---|\n| c | d |\n| e | f |");
  cellsBetween(editor, ["c", "d"]);
  others(editor, (text) => {
    const at = runsIn(text).find(({ marker }) => marker?.get("type") === "cell")?.start ?? 0;
    text.insertEmbed(at, markerOf({ type: "cell", column: "new" }));
  });

  expect(editor.view.state.selection.$from.parent.textContent).toBe("d");
});

test("[DOC-33] a block moves past what is left of a table that someone removed", () => {
  const editor = editing(["o|ne", "two"]);
  others(editor, (text) => { text.insertEmbed(text.toString().indexOf("two") + 1, markerOf({ type: "end" })); });
  press(editor, "Shift-Alt-ArrowDown");
  press(editor, "Shift-Alt-ArrowDown");

  expect(editor.view.state.doc.children.filter(({ isTextblock }) => isTextblock).map(({ textContent }) => textContent)).toStrictEqual(["two", "one"]);
});
