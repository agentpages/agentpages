import { expect, test } from "vitest";
import { Transform } from "prosemirror-transform";
import type { Node } from "prosemirror-model";
import { blocksIn, parseMarkdown, printMarkdown, schema, stepsWritten, tooLargeOf, yjsOf } from "@agentpages/prose";
import { docFrom, done, refused, sampleTableDoc, textOf as readProse } from "./support/prose.ts";
import { cell, END, rowPart, TABLE, textOf } from "./support/table-parts.ts";

const makeRow = (id: string, { column, text, blockId }: { column: string; text: string; blockId: string }): Node =>
  schema.nodes.row.create({ id }, [
    schema.nodes.cell.create({ column }, [schema.nodes.textblock.create({ id: blockId }, [schema.text(text)])]),
  ]);

test("[DOC-26] [DOC-29] [DOC-32] table cells parse self-closing br with space and multi-space check items", () => {
  const spacedBr = parseMarkdown("| H |\n|---|\n| one<br />two |");
  expect(spacedBr.blocks[0]?.child(1).child(0).textContent).toBe("one\ntwo");

  const doubleSpaceTask = parseMarkdown("| H |\n|---|\n| - [x]  done |");
  const taskBlock = doubleSpaceTask.blocks[0]?.child(1).child(0).child(0);
  expect(taskBlock?.attrs).toMatchObject({ kind: "check", checked: true });
  expect(taskBlock?.textContent).toBe("done");
});

test("[PROSE-1] toggles parse details attributes and preserve sibling list columns", () => {
  const openToggle = parseMarkdown("<details open>\n<summary>Shown</summary>\n\nInside\n</details>");
  expect(openToggle.blocks[0]?.attrs.kind).toBe("toggle");
  expect(openToggle.blocks[0]?.textContent).toBe("Shown");
  expect(openToggle.blocks[1]?.attrs.depth).toBe(1);

  const siblingLists = parseMarkdown("<details>\n<summary>T</summary>\n1. one\n- sibling\n</details>");
  const sibling = siblingLists.blocks.find((block) => block.textContent === "sibling");
  expect(sibling?.attrs.depth).toBe(1);
});

test("[PROSE-1] [PROSE-61] printMarkdown falls back to printer for marked footnote atoms", () => {
  const para = schema.nodes.textblock.create({ id: "p1" }, [
    schema.text("See "),
    schema.nodes.footnote.create({ note: "n1" }, null, [schema.marks.bold.create()]),
  ]);
  expect(printMarkdown([para])).toBe("See **[^n1]**");
});

test("[DOC-27] [DOC-29] [DOC-32] [DOC-33] table cell ops align by quote, reject rowspan overflow and colspan cuts, shrink spans, drop blanks, and read column width past spanned header", () => {
  const doc = sampleTableDoc();
  const id = String(doc.child(1).attrs.id);

  const aligned = done(doc, { op: "set", target: { find: "Ship" }, align: "right" }).doc;
  expect(aligned.child(1).child(1).child(0).attrs.align).toBe("right");

  const overflow = refused(doc, { op: "set", target: { blocks: [id], row: 2, col: 1 }, rowspan: 3 });
  expect(overflow.code).toBe("wrong_target");
  expect(overflow.message).toContain("A cell cannot be in more");

  const wideRight = done(doc, { op: "set", target: { blocks: [id], row: 2, col: 2 }, colspan: 2 }).doc;
  const cutCol = refused(wideRight, { op: "set", target: { blocks: [id], row: 2, col: 1 }, colspan: 2 });
  expect(cutCol.code).toBe("wrong_target");
  expect(cutCol.message).toContain("cuts another merged cell");

  const tall = done(doc, { op: "set", target: { blocks: [id], row: 2, col: 1 }, rowspan: 2 }).doc;
  const shrunk = done(tall, { op: "delete", target: { blocks: [id], row: 3 }, force: true }).doc;
  expect(shrunk.child(1).child(1).child(0).attrs.rowspan).toBe(1);

  const blanked = docFrom("| A | B |\n|---|---|\n|  | kept |");
  const blankId = String(blanked.child(0).attrs.id);
  const mergedBlank = done(blanked, { op: "set", target: { blocks: [blankId], row: 2, col: 1 }, colspan: 2 }).doc;
  expect(mergedBlank.child(0).child(1).child(0).childCount).toBe(1);
  expect(mergedBlank.child(0).child(1).child(0).textContent).toBe("kept");

  const headerSpan = done(doc, { op: "set", target: { blocks: [id], row: 1, col: 1 }, colspan: 2 }).doc;
  const withWidth = done(headerSpan, { op: "set", target: { blocks: [id], row: 2, col: 1 }, width: 200 }).doc;
  expect(readProse(withWidth, { kind: "document" })).toContain("(col 1: width=200)");
});

test("[PROSE-19] [PROSE-46] table followed by paragraph splits cleanly into separate write units", () => {
  const withTail = textOf(["start", { type: "textblock", id: "p0" }]);
  const insertTr = new Transform(schema.node("doc", null, blocksIn(withTail)));
  const rows = [
    makeRow("r1", { column: "c1", text: "a".repeat(30), blockId: "b1" }),
    makeRow("r2", { column: "c1", text: "b".repeat(30), blockId: "b2" }),
    makeRow("r3", { column: "c1", text: "c".repeat(30), blockId: "b3" }),
  ];
  insertTr.replaceWith(0, insertTr.doc.content.size, [
    schema.nodes.table.create({ id: "t1" }, rows),
    schema.nodes.textblock.create({ id: "p9" }, [schema.text("tail")]),
  ]);
  expect(tooLargeOf(withTail, [[insertTr], 1500])).toBeUndefined();
  stepsWritten(withTail, [[insertTr], { most: 1500 }]);
  const resultBlocks = blocksIn(withTail);
  expect(resultBlocks).toHaveLength(2);
  expect(resultBlocks[0]?.childCount).toBe(3);
  expect(resultBlocks[1]?.textContent).toBe("tail");
});

test("[PROSE-19] [PROSE-46] replacing all rows of a sole table writes in one whole transaction", () => {
  const sole = textOf([
    TABLE,
    rowPart("r1"),
    cell("c1"),
    "old1",
    { type: "textblock", id: "b1" },
    rowPart("r2"),
    cell("c1"),
    "old2",
    { type: "textblock", id: "b2" },
    END,
  ]);
  const replaceTr = new Transform(schema.node("doc", null, blocksIn(sole)));
  replaceTr.replaceWith(
    0,
    replaceTr.doc.content.size,
    schema.nodes.table.create({ id: "t1" }, [
      makeRow("r3", { column: "c9", text: "new1", blockId: "b9" }),
      makeRow("r4", { column: "c9", text: "new2", blockId: "b10" }),
    ]),
  );
  let transactions = 0;
  yjsOf(sole).on("afterTransaction", () => {
    transactions += 1;
  });
  stepsWritten(sole, [[replaceTr], { most: 5000 }]);
  expect(transactions).toBe(1);
});
