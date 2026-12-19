import { complete, edit, MOST_CELLS, schema } from "@agentpages/prose";
import { Transform } from "prosemirror-transform";
import type { Node } from "prosemirror-model";
import { expect, test } from "vitest";
import { counting, docFrom, done, NAMES, refused, sampleTableDoc, textOf } from "./support/prose.ts";

const readDoc = (doc: Node): string => textOf(doc, { kind: "document" });

const tid = (doc: Node): string => String(doc.child(1).attrs.id);

const tableDoc = (): Node => sampleTableDoc();

const styledMerged = (): { doc: Node; id: string } => {
  const base = tableDoc();
  const id = tid(base);
  const mergedDoc = done(
    base,
    { op: "set", target: { blocks: [id], row: 2, col: 1 }, colspan: 2 },
    { op: "set", target: { blocks: [id], row: 2, col: 3 }, rowspan: 2 },
  ).doc;
  const doc = done(
    mergedDoc,
    { op: "set", target: { blocks: [id], row: 2, col: 1 }, color: "yellow" },
    { op: "set", target: { blocks: [id], row: 2, col: 3 }, color: "blue" },
  ).doc;
  return { doc, id };
};

test("[DOC-32] refuses invalid width, out-of-bounds spans, row spans, and stray cell attributes", () => {
  const doc = tableDoc();
  const id = tid(doc);

  const badWidth = refused(doc, { op: "set", target: { blocks: [id], col: 1 }, width: "wide" });
  expect(badWidth.code).toBe("wrong_target");
  expect(badWidth.message).toContain("pixels");

  const tooWide = refused(doc, { op: "set", target: { blocks: [id], row: 1, col: 1 }, colspan: 10 });
  expect(tooWide.code).toBe("wrong_target");
  expect(tooWide.message).toContain("3 rows and 3 columns");

  const rowSpan = refused(doc, { op: "set", target: { blocks: [id], row: 1 }, colspan: 2 });
  expect(rowSpan.code).toBe("wrong_target");
  expect(rowSpan.message).toContain("one cell");

  const stray = refused(doc, { op: "set", target: { blocks: [id], row: 1, col: 1 }, level: 2 });
  expect(stray.code).toBe("wrong_target");
  expect(stray.message).toContain("Cells have no `level`");

  const justified = refused(doc, { op: "set", target: { blocks: [id], row: 1, col: 1 }, align: "justify" });
  expect(justified.code).toBe("wrong_target");
  expect(justified.message).toContain("Cells are aligned left, center or right.");
});

test("[DOC-35] replacing cell markdown keeps the existing textblock id", () => {
  const doc = tableDoc();
  const id = tid(doc);
  const cellBefore = String(doc.child(1).child(1).child(1).child(0).attrs.id);
  const after = done(doc, { op: "replace", target: { blocks: [id], row: 2, col: 2 }, content: { markdown: "**Cara**" }, force: true }).doc;
  expect(String(after.child(1).child(1).child(1).child(0).attrs.id)).toBe(cellBefore);
});

test("[DOC-29] routes quoted cell attributes, non-cell quotes, multi-block cell targets, and table sides", () => {
  const doc = tableDoc();
  const id = tid(doc);

  expect(readDoc(done(doc, { op: "set", target: { find: "Ship" }, header: false }).doc)).toContain("|  |  |  |\n|---|:-:|--:|");
  expect(readDoc(done(doc, { op: "set", target: { find: "Ship" }, width: 120 }).doc)).toContain("(col 1: width=120)");
  expect(readDoc(done(doc, { op: "set", target: { find: "Ship" }, colspan: 2 }).doc)).toContain("(row 2 col 1: colspan=2)");
  expect(readDoc(done(doc, { op: "set", target: { find: "Ship" }, rowspan: 2 }).doc)).toContain("(row 2 col 1: rowspan=2)");
  expect(readDoc(done(doc, { op: "set", target: { find: "Plan" }, align: "center" }).doc)).toContain("align=center");

  const multi = refused(doc, { op: "replace", target: { blocks: [id, "a0"], row: 1 }, content: { markdown: "| A | B | C |" }, force: true });
  expect(multi.code).toBe("wrong_target");
  expect(multi.message).toContain("alone");

  const empty = refused(doc, { op: "replace", target: { blocks: [], row: 1 }, content: { markdown: "| A |" }, force: true });
  expect(empty.code).toBe("wrong_target");
  expect(empty.message).toContain("alone");

  const atStart = done(doc, { op: "insert", at: { blocks: [id] }, side: "start", content: { markdown: "| Top | Eve | Thu |" } }).doc;
  expect(readDoc(atStart)).toContain("| Top | Eve | Thu |\n|---|:-:|--:|\n| Item | Owner | Due |");

  const beforeTable = done(doc, { op: "insert", at: { blocks: [id] }, side: "before", content: { markdown: "Intro" } }).doc;
  expect(beforeTable.child(1).textContent).toBe("Intro");

  const multiInsert = done(doc, { op: "insert", at: { blocks: [id, "a0"] }, side: "end", content: { markdown: "Note" } }).doc;
  expect(multiInsert.child(2).textContent).toBe("Note");

  const movedTable = done(doc, { op: "move", target: { blocks: [id] }, at: { blocks: ["a0"] }, side: "before" }).doc;
  expect(movedTable.child(0).type.name).toBe("table");
});

test("[DOC-28] replaces rows and columns, clears trailing cells, and refuses wrong counts", () => {
  const doc = tableDoc();
  const id = tid(doc);

  const tooTall = refused(doc, { op: "insert", at: { blocks: [id], col: 1 }, side: "after", content: { markdown: "A\nB\nC\nD" } });
  expect(tooTall.code).toBe("wrong_target");
  expect(tooTall.message).toContain("4 by 1 cells");

  const rowReplaced = done(doc, { op: "replace", target: { blocks: [id], row: 2 }, content: { markdown: "| X | Y |" }, force: true });
  expect(rowReplaced.notices).toEqual([]);
  expect(readDoc(rowReplaced.doc)).toContain("| X | Y |  |");
  expect(readDoc(rowReplaced.doc)).toContain("| Item | Owner | Due |");

  const rowBefore = done(doc, { op: "insert", at: { blocks: [id], row: 2 }, side: "before", content: { markdown: "| Pre | Zoe | Wed |" } });
  expect(readDoc(rowBefore.doc)).toContain("| Item | Owner | Due |\n|---|:-:|--:|\n| Pre | Zoe | Wed |\n| Ship | Ann | Fri |");

  const colReplaced = done(doc, { op: "replace", target: { blocks: [id], col: 2 }, content: { markdown: "Lead\nCara\nDan" }, force: true });
  expect(readDoc(colReplaced.doc)).toContain("| Item | Lead | Due |");
  expect(readDoc(colReplaced.doc)).toContain("| Ship | Cara | Fri |");
  expect(readDoc(colReplaced.doc)).toContain("| Test | Dan | Mon |");

  const twoRows = refused(doc, { op: "replace", target: { blocks: [id], row: 2 }, content: { markdown: "| A | B | C |\n| D | E | F |" }, force: true });
  expect(twoRows.code).toBe("wrong_target");
  expect(twoRows.message).toContain("Write one row in place of one");

  const twoCols = refused(doc, { op: "replace", target: { blocks: [id], col: 2 }, content: { markdown: "| A | B |\n| C | D |\n| E | F |" }, force: true });
  expect(twoCols.code).toBe("wrong_target");
  expect(twoCols.message).toContain("Write one col in place of one");
});

test("[DOC-35] checks non-table targets, cell_none code, deleting last line, and cell limit", () => {
  const doc = tableDoc();
  const id = tid(doc);

  const notTable = refused(doc, { op: "replace", target: { blocks: ["a0"], row: 1, col: 1 }, content: { text: "x" }, force: true });
  expect(notTable.code).toBe("wrong_target");
  expect(notTable.message).toContain("is not a table");

  expect(refused(doc, { op: "replace", target: { blocks: [id], row: 9, col: 1 }, content: { text: "x" }, force: true }).code).toBe("cell_none");

  const oneByOne = done(docFrom("# H\n\n| A |\n|---|"), { op: "insert", at: { root: true }, side: "end", content: { text: "" } }).doc;
  const smallId = String(oneByOne.child(1).attrs.id);
  const delRow = done(oneByOne, { op: "delete", target: { blocks: [smallId], row: 1 }, force: true });
  expect(delRow.notices).toEqual([]);
  expect(delRow.doc.childCount).toBe(1);

  const delCol = done(oneByOne, { op: "delete", target: { blocks: [smallId], col: 1 }, force: true });
  expect(delCol.notices).toEqual([]);
  expect(delCol.doc.childCount).toBe(1);

  const cols = 50;
  const header = `|${" a |".repeat(cols)}\n|${"---|".repeat(cols)}`;
  const wideDoc = done(docFrom(header), { op: "insert", at: { root: true }, side: "end", content: { text: "" } }).doc;
  const wideId = String(wideDoc.child(0).attrs.id);
  const manyRows = Array.from({ length: Math.ceil(MOST_CELLS / cols) }, () => "| x |").join("\n");
  const over = refused(wideDoc, { op: "insert", at: { blocks: [wideId] }, side: "end", content: { markdown: manyRows } });
  expect(over.code).toBe("wrong_target");
  expect(over.message).toContain("at most");
});

test("[DOC-35] edits cells with text preservation, start/end inserts, blank cells, and invalid side refusal", () => {
  const doc = tableDoc();
  const id = tid(doc);

  const boldCell = done(doc, { op: "format", target: { blocks: [id], row: 2, col: 2 }, bold: true }).doc;
  const keptBold = done(boldCell, { op: "replace", target: { blocks: [id], row: 2, col: 2 }, content: { text: "Cara" }, force: true }).doc;
  expect(readDoc(keptBold)).toContain("| Ship | **Cara** | Fri |");

  const startText = done(doc, { op: "insert", at: { blocks: [id], row: 3, col: 2 }, side: "start", content: { text: "Mr. " } }).doc;
  expect(readDoc(startText)).toContain("| Test | Mr. Bob<br>- one<br>- two | Mon |");

  const endText = done(doc, { op: "insert", at: { blocks: [id], row: 3, col: 2 }, side: "end", content: { text: "!" } }).doc;
  expect(readDoc(endText)).toContain("| Test | Bob<br>- one<br>- two! | Mon |");

  const badSide = refused(doc, { op: "insert", at: { blocks: [id], row: 2, col: 2 }, side: "after", content: { text: "x" } });
  expect(badSide.code).toBe("wrong_target");
  expect(badSide.message).toContain("Beside a cell");

  const cleared = done(doc, { op: "delete", target: { blocks: [id], row: 2, col: 2 }, force: true }).doc;
  const intoBlank = done(cleared, { op: "insert", at: { blocks: [id], row: 2, col: 2 }, side: "end", content: { markdown: "new" } }).doc;
  expect(readDoc(intoBlank)).toContain("| Ship | new | Fri |");

  const prepended = done(doc, { op: "insert", at: { blocks: [id], row: 2, col: 2 }, side: "start", content: { markdown: "- first" } }).doc;
  expect(readDoc(prepended)).toContain("| Ship | - first<br><br>Ann | Fri |");

  const appended = done(doc, { op: "insert", at: { blocks: [id], row: 2, col: 2 }, side: "end", content: { markdown: "- last" } }).doc;
  expect(readDoc(appended)).toContain("| Ship | Ann<br>- last | Fri |");
});

test("[DOC-33] re-merges empty covered cells and unmerges filled ones without leaking fill", () => {
  const { doc, id } = styledMerged();
  const kept = done(doc, {
    op: "replace",
    target: { blocks: [id] },
    content: { markdown: "| Item | Owner | Due |\n|---|---|---|\n| Go |  | Now |\n| Stay | Bob |  |" },
    force: true,
  }).doc;
  expect(readDoc(kept)).toContain("|---|---|---|");
  expect(readDoc(kept)).toContain("(row 2 col 1: color=yellow, colspan=2)");
  expect(readDoc(kept)).toContain("(row 2 col 3: color=blue, rowspan=2)");

  const unmerged = done(doc, {
    op: "replace",
    target: { blocks: [id] },
    content: { markdown: "| Item | Owner | Due |\n|---|---|---|\n| Go | Cara | Now |\n| Stay | Bob | Later |" },
    force: true,
  }).doc;
  expect(readDoc(unmerged)).not.toContain("colspan=2");
  expect(readDoc(unmerged)).not.toContain("rowspan=2");
  expect(readDoc(unmerged)).not.toContain("row 2 col 2: color=yellow");
  expect(readDoc(unmerged)).not.toContain("row 3 col 3: color=blue");
});

test("[DOC-33] table successor drops merges when partly filled or when table shape changes", () => {
  const { doc, id } = styledMerged();
  const wide = done(tableDoc(), { op: "set", target: { blocks: [id], row: 2, col: 1 }, colspan: 3 }).doc;
  const partial = done(wide, {
    op: "replace",
    target: { blocks: [id] },
    content: { markdown: "| Item | Owner | Due |\n|---|---|---|\n| Go |  | Filled |\n| Test | Bob | Mon |" },
    force: true,
  }).doc;
  expect(readDoc(partial)).not.toContain("colspan=3");

  const fewerRows = done(doc, {
    op: "replace",
    target: { blocks: [id] },
    content: { markdown: "| A | B | C |\n|---|---|---|\n| 1 | 2 | 3 |" },
    force: true,
  }).doc;
  expect(readDoc(fewerRows)).not.toContain("color=yellow");

  const fewerCols = done(doc, {
    op: "replace",
    target: { blocks: [id] },
    content: { markdown: "| A | B |\n|---|---|\n| 1 | 2 |\n| 3 | 4 |" },
    force: true,
  }).doc;
  expect(readDoc(fewerCols)).not.toContain("color=yellow");
});

test("[DOC-32] table diff, repair, width on spans, pipe-table row insert, and empty cell insert", () => {
  const doc = tableDoc();
  const id = tid(doc);

  expect(done(doc, { op: "set", target: { blocks: [id] }, header: false }).transform.steps).toHaveLength(1);
  expect(() => edit(doc, { ops: [{ op: "set", target: { blocks: [] }, header: false }], by: { id: "agent" }, random: counting(), names: NAMES })).toThrow(RangeError);

  const merged = done(doc, { op: "set", target: { blocks: [id], row: 2, col: 1 }, colspan: 2 }).doc;
  const widened = done(merged, { op: "set", target: { blocks: [id], col: 1 }, width: 120 }).doc;
  expect(widened.child(1).child(1).child(0).attrs.width).toBeNull();

  const pipeInsert = done(doc, {
    op: "insert",
    at: { blocks: [id], row: 2 },
    side: "after",
    content: { markdown: "| A | B | C |\n|---|---|---|\n| 1 | 2 | 3 |" },
  }).doc;
  expect(readDoc(pipeInsert)).toContain("| A | B | C |\n| 1 | 2 | 3 |");

  expect(refused(doc, { op: "replace", target: { blocks: [id], row: 2, col: 2 }, content: { markdown: "ok\n\n# Heading" }, force: true }).code).toBe("wrong_target");

  const emptyCell = schema.nodes.cell.create({ column: "c0" });
  const rawTable = schema.nodes.table.create({ id: "t0" }, [schema.nodes.row.create({ id: "r0" }, [emptyCell])]);
  const rawDoc = schema.node("doc", null, [rawTable]);
  expect(readDoc(done(rawDoc, { op: "insert", at: { blocks: ["t0"], row: 1, col: 1 }, side: "start", content: { text: "hi" } }).doc)).toContain("| hi |");

  const uncolumned = schema.node("doc", null, [
    schema.nodes.table.create({ id: "t0" }, [schema.nodes.row.create({ id: "r0" }, [schema.nodes.cell.create(null, [schema.nodes.textblock.create({ id: "b0" })])])]),
  ]);
  const tr = new Transform(uncolumned);
  complete(tr, counting());
  expect(typeof tr.doc.child(0).child(0).child(0).attrs.column).toBe("string");
});
