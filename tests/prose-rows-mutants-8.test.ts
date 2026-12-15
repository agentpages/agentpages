import { expect, test } from "vitest";
import { Transform } from "prosemirror-transform";
import type { Node } from "prosemirror-model";
import { blocksIn, schema, tooLargeOf } from "@agentpages/prose";
import { bullet, cell, END, type Parts, rowPart, TABLE, textOf } from "./support/table-parts.ts";

const BIG = "x".repeat(120);

const textNode = (id: string, words: string): Node => schema.node("textblock", { id, kind: "bullet" }, [schema.text(words)]);

const cellNode = (column: string, blocks: readonly Node[]): Node => schema.node("cell", { column }, blocks);

const rowNode = (id: string, cells: readonly Node[]): Node => schema.node("row", { id }, cells);

const tableNode = (id: string, rows: readonly Node[]): Node => schema.node("table", { id }, rows);

const sizeCheck = (parts: Parts, [next, most]: [readonly Node[], number]): ReturnType<typeof tooLargeOf> => {
  const text = textOf(parts);
  const edit = new Transform(schema.node("doc", null, blocksIn(text)));
  edit.replaceWith(0, edit.doc.content.size, next);
  return tooLargeOf(text, [[edit], most]);
};

const bigRow = (id: string, blockId: string): Node => rowNode(id, [cellNode("c1", [textNode(blockId, BIG)])]);

const appended = (rows: readonly Node[]): Node => tableNode("t1", [...rows, bigRow("r2", "b2"), bigRow("r3", "b3")]);

const ONE_ROW_PARTS: Parts = [TABLE, rowPart("r1"), cell("c1"), "a", bullet("b1"), END];

test("[DOC-26] [LIVE-18] [PROSE-46] adding two rows at the end of a staying table splits by row", () => {
  const parts: Parts = ["lead", bullet("p0"), ...ONE_ROW_PARTS];
  const kept = rowNode("r1", [cellNode("c1", [textNode("b1", "a")])]);
  expect(sizeCheck(parts, [[textNode("p0", "lead!"), appended([kept])], 1300])).toBeUndefined();
});

test("[DOC-26] [LIVE-18] [PROSE-46] adding a block in a kept cell while appending rows still splits by row", () => {
  const kept = rowNode("r1", [cellNode("c1", [textNode("b1", "a"), textNode("bnew", "more")])]);
  expect(sizeCheck(ONE_ROW_PARTS, [[appended([kept])], 1300])).toBeUndefined();
});

test("[DOC-26] [LIVE-18] [PROSE-46] reordering blocks in a kept cell while appending rows still splits by row", () => {
  const parts: Parts = [TABLE, rowPart("r1"), cell("c1"), "first", bullet("b1"), "second", bullet("b2"), END];
  const kept = rowNode("r1", [cellNode("c1", [textNode("b2", "second"), textNode("b1", "first")])]);
  expect(sizeCheck(parts, [[tableNode("t1", [kept, bigRow("r2", "b3"), bigRow("r3", "b4")])], 1300])).toBeUndefined();
});

test("[DOC-26] [LIVE-18] [PROSE-46] deleting a second table while appending rows to a staying table splits by row", () => {
  const parts: Parts = [...ONE_ROW_PARTS, { type: "table", id: "t2" }, rowPart("s1"), cell("c1"), "z", bullet("sb1"), END];
  const kept = rowNode("r1", [cellNode("c1", [textNode("b1", "a")])]);
  expect(sizeCheck(parts, [[appended([kept])], 1300])).toBeUndefined();
});

test("[DOC-26] [LIVE-18] [PROSE-46] reordering two tables while appending rows to one still splits by row", () => {
  const parts: Parts = [...ONE_ROW_PARTS, { type: "table", id: "t2" }, rowPart("s1"), cell("c1"), "z", bullet("sb1"), END];
  const keptOne = rowNode("r1", [cellNode("c1", [textNode("b1", "a")])]);
  const keptTwo = rowNode("s1", [cellNode("c1", [textNode("sb1", "z")])]);
  expect(sizeCheck(parts, [[tableNode("t2", [keptTwo]), appended([keptOne])], 2400])).toBeUndefined();
});

test("[DOC-26] [LIVE-18] [PROSE-46] changing a kept cell color while appending rows still splits by row", () => {
  const colored = rowNode("r1", [schema.node("cell", { column: "c1", color: "yellow" }, [textNode("b1", "a")])]);
  expect(sizeCheck(ONE_ROW_PARTS, [[appended([colored])], 1300])).toBeUndefined();
});

test("[DOC-28] [LIVE-18] [PROSE-46] replacing a row tied by a rowspan cell cannot split by row", () => {
  const parts: Parts = [
    TABLE,
    rowPart("r1"), cell("c1"), "a", bullet("b1"), cell("c2"), "b", bullet("b2"),
    rowPart("r2"), { ...cell("c1"), rowspan: 2 }, "c", bullet("b3"), cell("c2"), "d", bullet("b4"),
    rowPart("r3"), cell("c2"), BIG, bullet("b5"),
    END,
  ];
  const r1 = rowNode("r1", [cellNode("c1", [textNode("b1", "a")]), cellNode("c2", [textNode("b2", "b")])]);
  const r2 = rowNode("r2", [schema.node("cell", { column: "c1", rowspan: 2 }, [textNode("b3", "c")]), cellNode("c2", [textNode("b4", "d")])]);
  const r3b = rowNode("r3b", [cellNode("c2", [textNode("b6", BIG)])]);
  const next = [tableNode("t1", [r1, r2, r3b])];

  expect(sizeCheck(parts, [next, 1300])).toBe("row");
});

test("[DOC-26] [LIVE-18] [PROSE-46] moving a block out of a removed row cannot split by row", () => {
  const parts: Parts = [
    TABLE,
    rowPart("r1"), cell("c1"), "a", bullet("b1"),
    rowPart("r2"), cell("c1"), BIG, bullet("b2"),
    rowPart("r3"), cell("c1"), BIG, bullet("b3"),
    END,
  ];
  const r1 = rowNode("r1", [cellNode("c1", [textNode("b1", "a")])]);
  const next = [tableNode("t1", [r1]), textNode("b2", BIG)];

  expect(sizeCheck(parts, [next, 1300])).toBe("row");
});

test("[DOC-26] [LIVE-18] [PROSE-46] swapping two rows in a staying table cannot split by row", () => {
  const parts: Parts = [
    TABLE,
    rowPart("r1"), cell("c1"), "one", bullet("b1"),
    rowPart("r2"), cell("c1"), "two", bullet("b2"),
    END,
  ];
  const r1 = rowNode("r1", [cellNode("c1", [textNode("b1", "one")])]);
  const r2 = rowNode("r2", [cellNode("c1", [textNode("b2", "two")])]);
  const next = [tableNode("t1", [r2, r1, bigRow("r3", "b3")])];

  expect(sizeCheck(parts, [next, 1800])).toBe("row");
});

test("[DOC-28] [LIVE-18] [PROSE-46] changing a kept cell colspan while appending rows cannot split by row", () => {
  const wide = rowNode("r1", [schema.node("cell", { column: "c1", colspan: 2 }, [textNode("b1", "a")])]);
  expect(sizeCheck(ONE_ROW_PARTS, [[appended([wide])], 1300])).toBe("row");
});

test("[DOC-26] [LIVE-18] [PROSE-46] replacing every row of a staying table cannot split by row", () => {
  expect(sizeCheck(ONE_ROW_PARTS, [[appended([])], 1300])).toBe("row");
});

test("[DOC-26] [LIVE-18] [PROSE-46] replacing every block in a kept cell while appending rows cannot split by row", () => {
  const replaced = rowNode("r1", [cellNode("c1", [textNode("b_replaced", "new")])]);
  expect(sizeCheck(ONE_ROW_PARTS, [[appended([replaced])], 1300])).toBe("row");
});
