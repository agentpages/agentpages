import { TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { editing, paste, press, type } from "../support/doc-editor.ts";
import { caretAfter, click, posOf } from "../support/doc-caret.ts";
import { editingTable, readBack } from "../support/doc-tables.ts";

const pastedHeader = (html: string): unknown => {
  const editor = editing(["|"]);
  paste(editor, { html });
  return editor.view.state.doc.firstChild?.attrs.header;
};

test("[DOC-26] [DOC-30] [DOC-31] [DOC-33] pasted HTML tables preserve spans, alignment, fill, and ignore captions", async () => {
  const editor = editing(["|"]);
  paste(editor, {
    html: [
      "<table><caption>Cap</caption><colgroup><col><col></colgroup>",
      '<tr><td colspan="2">ab</td><td rowspan="2" data-align="center" data-color="green">c</td></tr>',
      '<tr><td colspan="0" rowspan="x2">d</td><td colspan="2x">e</td></tr></table>',
    ].join(""),
  });
  const text = await readBack(editor);

  const table = editor.view.state.doc.firstChild;
  expect(table?.child(1).child(0).attrs).toMatchObject({ colspan: 1, rowspan: 1 });
  expect(table?.child(1).child(1).attrs).toMatchObject({ colspan: 1, rowspan: 1 });
  expect(text).not.toContain("Cap");
  expect(text).toContain("colspan=2");
  expect(text).toContain("rowspan=2");
  expect(text).toContain(":-:");
  expect(text).toContain("color=green");
});

test("[DOC-26] [DOC-29] pasted HTML tables detect header rows from data-header, thead, or an all-th first row", () => {
  expect(pastedHeader("<table><tr><td>a</td><td>b</td></tr></table>")).toBe(false);
  expect(pastedHeader("<table data-header><tr><td>a</td><td>b</td></tr></table>")).toBe(true);
  expect(pastedHeader("<table><thead><tr><td>a</td><td>b</td></tr></thead></table>")).toBe(true);
  expect(pastedHeader("<table><tr><th>a</th><th>b</th></tr><tr><td>c</td><td>d</td></tr></table>")).toBe(true);
  expect(pastedHeader("<table><tr><th>a</th><td>b</td></tr></table>")).toBe(false);
  expect(pastedHeader("<table></table>")).not.toBe(true);
});

test("[DOC-26] pasted tabbed text becomes a trimmed rectangular table only outside tables and with multiple tabbed rows", async () => {
  const [single, mixed, ragged, inside] = [editing(["|"]), editing(["|"]), editing(["|"]), editingTable()];
  paste(single, { text: "a\tb" });
  paste(mixed, { text: "a\tb\nc" });
  paste(ragged, { text: " a \tb\tc\n \td" });
  caretAfter(inside, "a");
  paste(inside, { text: "q\tr\ns\tt" });

  expect(single.view.state.doc.firstChild?.type.name).toBe("textblock");
  expect(mixed.view.state.doc.firstChild?.type.name).toBe("textblock");
  expect(ragged.view.state.doc.firstChild?.child(0).child(0).textContent).toBe("a");
  expect(ragged.view.state.doc.firstChild?.child(1).child(0).textContent).toBe("");
  expect(await readBack(ragged)).toBe("| a | b | c |\n|---|---|---|\n|  | d |  |");
  expect(inside.view.state.doc.childCount).toBe(1);
});

test("[DOC-27] [DOC-28] edge bars on a non-square table add rows and columns at the end and move the caret there", async () => {
  const editor = editingTable("| a | b | c |\n|---|---|---|\n| d | e | f |");
  caretAfter(editor, "a");
  click(editor, "Add a column");
  await type(editor, "1");
  caretAfter(editor, "a");
  click(editor, "Add a row");
  await type(editor, "2");

  expect(await readBack(editor)).toBe("| a | b | c | 1 |\n|---|---|---|---|\n| d | e | f |  |\n| 2 |  |  |  |");

  const tall = editingTable("| a | b |\n|---|---|\n| c | d |\n| e | f |");
  caretAfter(tall, "a");
  click(tall, "Add a row");
  await type(tall, "3");
  expect(await readBack(tall)).toBe("| a | b |\n|---|---|\n| c | d |\n| e | f |\n| 3 |  |");
});

test("[DOC-27] [DOC-28] deleting a row puts the caret in the previous row and Delete table removes the table", async () => {
  const first = editingTable("top\n\n| a | b |\n|---|---|\n| c | d |\n| e | f |");
  caretAfter(first, "c");
  click(first, "Row menu");
  click(first, "Delete row");
  await type(first, "1");
  expect(await readBack(first)).toBe("top\n| 1a | b |\n|---|---|\n| e | f |");

  const second = editingTable("top\n\n| a | b |\n|---|---|\n| c | d |\n| e | f |");
  caretAfter(second, "e");
  click(second, "Row menu");
  click(second, "Delete row");
  await type(second, "2");
  expect(await readBack(second)).toBe("top\n| a | b |\n|---|---|\n| 2c | d |");

  click(second, "Row menu");
  click(second, "Delete table");
  expect(await readBack(second)).toBe("top");
});

test("[DOC-29] toggling the header row off and back on updates the table", () => {
  const editor = editingTable();
  caretAfter(editor, "a");
  click(editor, "Row menu");
  click(editor, "Plain first row");
  expect(editor.view.state.doc.firstChild?.attrs.header).toBe(false);

  click(editor, "Row menu");
  click(editor, "Header row");
  expect(editor.view.state.doc.firstChild?.attrs.header).toBe(true);
});

test("[DOC-26] slash /table replaces a blank paragraph, inserts after non-empty or heading blocks, and ignores tables", async () => {
  const blank = editing(["|"]);
  await type(blank, "/table");
  press(blank, "Enter");
  expect(blank.view.state.doc.children.map(({ type: { name } }) => name)).toStrictEqual(["table"]);

  const para = editing(["hi |"]);
  await type(para, "/table");
  press(para, "Enter");
  expect(para.view.state.doc.children.map(({ type: { name } }) => name)).toStrictEqual(["textblock", "table"]);

  const heading = editing(["# |"]);
  await type(heading, "/table");
  press(heading, "Enter");
  expect(heading.view.state.doc.children.map(({ type: { name } }) => name)).toStrictEqual(["textblock", "table"]);

  const inside = editingTable();
  caretAfter(inside, "a");
  await type(inside, " /table");
  press(inside, "Enter");
  expect(inside.view.state.doc.childCount).toBe(1);
});

test("[DOC-33] typing over selected cells writes in the head cell even when selected backwards after another block", async () => {
  const editor = editingTable("top\n\n| a | b |\n|---|---|\n| c | d |");
  const { doc } = editor.view.state;
  editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(doc, posOf(editor, "d") + 1, posOf(editor, "a"))));
  const { view } = editor;
  const { from, to } = view.state.selection;
  view.someProp("handleTextInput", (handle) => handle(view, from, to, "x", () => view.state.tr));

  expect(await readBack(editor)).toBe("top\n| x |  |\n|---|---|\n|  |  |");

  const trailing = editingTable("| a | b |\n|---|---|\n| c | d |\n\nafter");
  caretAfter(trailing, "d");
  press(trailing, "Tab");
  await type(trailing, "e");
  expect(await readBack(trailing)).toBe("| a | b |\n|---|---|\n| c | d |\n| e |  |\nafter");
});
