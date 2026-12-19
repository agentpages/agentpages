import { hashOf } from "@agentpages/prose";
import type { Node } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import { describe, expect, test } from "vitest";
import { docFrom, done, refused, textOf } from "./support/prose.ts";

const TABLE = `# Plan

| Item | Owner | Due |
| --- | :-: | --: |
| Ship | Ann | Fri |
| Test | Bob<br>- one<br>- two | Mon |`;

const doc = (): Node => done(docFrom(TABLE), { op: "insert", at: { root: true }, side: "end", content: { text: "" } }).doc;

const tableId = (): string => String(doc().child(1).attrs.id);

/** The same document, whose columns are called otherwise. */
const otherColumns = (): Node => {
  const edit = new Transform(doc());
  doc().descendants(({ attrs }, pos) => {
    if (typeof attrs.column === "string") edit.setNodeAttribute(pos, "column", `${attrs.column}x`);
  });
  return edit.doc;
};

const read = (now = doc()): string => textOf(now, { kind: "document" });

describe("tables", () => {
  test("[DOC-26] reads a Markdown pipe table back as one", () => {
    expect(read()).toMatch(/\| Item \| Owner \| Due \|\n\|---\|:-:\|--:\|\n\| Ship \| Ann \| Fri \|\n\| Test \| Bob<br>- one<br>- two \| Mon \|/u);
  });

  test("[DOC-35] edits one cell by row and column", () => {
    const now = done(doc(), { op: "replace", target: { blocks: [tableId()], row: 2, col: 2 }, content: { text: "Cara" }, force: true }).doc;
    expect(read(now)).toContain("| Ship | Cara | Fri |");
  });

  test("[DOC-27] inserts and deletes rows", () => {
    const now = done(doc(), { op: "insert", at: { blocks: [tableId()], row: 2 }, side: "after", content: { markdown: "| Fix | Dan | Tue |" } }).doc;
    expect(read(now)).toContain("| Ship | Ann | Fri |\n| Fix | Dan | Tue |\n| Test");
  });

  test("[PROSE-24] inserts rows as plain lines, with or without the bars at their ends", () => {
    const now = done(doc(), { op: "insert", at: { blocks: [tableId()], row: 2 }, side: "after", content: { markdown: "Fix | Dan | Tue\n| Pen | Eve | Wed" } }).doc;
    expect(read(now)).toContain("| Ship | Ann | Fri |\n| Fix | Dan | Tue |\n| Pen | Eve | Wed |\n| Test");
  });

  test("[DOC-28] adds a column to every row in one op", () => {
    const now = done(doc(), { op: "insert", at: { blocks: [tableId()], col: 1 }, side: "after", content: { markdown: "Size\nS\nL" } }).doc;
    expect(read(now)).toContain("| Item | Size | Owner | Due |");
    expect(read(now)).toContain("| Test | L | Bob");
  });

  test("[DOC-35] refuses a cell that is not there, naming the shape", () => {
    expect(refused(doc(), { op: "replace", target: { blocks: [tableId()], row: 9, col: 1 }, content: { text: "x" }, force: true }).message).toContain("3 rows and 3 columns");
  });
});

const edited = (...ops: Parameters<typeof done>[1][]): string => read(done(doc(), ...ops).doc);

const cells = (row?: number, col?: number): { blocks: string[]; row?: number; col?: number } => ({
  blocks: [tableId()],
  ...(row === undefined ? {} : { row }),
  ...(col === undefined ? {} : { col }),
});

describe("what cells are", () => {
  test("[DOC-29] marks the first row as a header, or not", () => {
    expect(edited({ op: "set", target: { blocks: [tableId()] }, header: false })).toContain("|  |  |  |\n|---|:-:|--:|\n| Item | Owner | Due |");
  });

  test("[DOC-30] aligns a column, and says where a cell differs", () => {
    expect(edited({ op: "set", target: cells(undefined, 1), align: "right" })).toContain("|--:|:-:|--:|");
    expect(edited({ op: "set", target: cells(2, 2), align: "left" })).toContain("(row 2 col 2: align=left)");
  });

  test("[DOC-31] fills cells from the palette, a row in one line, and takes the fill away", () => {
    const filled = done(doc(), { op: "set", target: cells(2), color: "yellow" }, { op: "set", target: cells(3, 1), color: "blue" }).doc;
    expect(read(filled)).toContain("(row 2: color=yellow) (row 3 col 1: color=blue)");
    expect(read(done(filled, { op: "set", target: cells(2), color: false }).doc)).not.toContain("yellow");
  });

  test("[DOC-32] sets the width of a column in pixels, within limits", () => {
    expect(edited({ op: "set", target: cells(undefined, 2), width: 160 }, { op: "set", target: cells(undefined, 3), width: 5 })).toContain("(col 2: width=160) (col 3: width=40)");
  });

  test("[DOC-33] merges cells with the words of all, and splits them again", () => {
    const merged = done(doc(), { op: "set", target: cells(2, 1), colspan: 2, rowspan: 2 }).doc;
    expect(read(merged)).toContain("(row 2 col 1: colspan=2, rowspan=2)\n| Item | Owner | Due |\n|---|:-:|--:|\n| Ship<br><br>Ann<br><br>Test<br><br>Bob<br>- one<br>- two |  | Fri |\n|  |  | Mon |");
    expect(read(done(merged, { op: "set", target: cells(3, 2), colspan: 1, rowspan: 1 }).doc)).toContain("|  |  | Mon |");
    expect(refused(merged, { op: "set", target: cells(1, 2), rowspan: 2 }).message).toContain("cuts another merged cell");
  });

  test("[DOC-34] writes lists in a cell, and reads them back", () => {
    const now = edited({ op: "replace", target: cells(2, 3), content: { markdown: "- [ ] one\n- [x] two" }, force: true });
    expect(now).toContain("| Ship | Ann | - [ ] one<br>- [x] two |");
  });

  test("[DOC-34] refuses what a cell cannot hold", () => {
    expect(refused(doc(), { op: "replace", target: cells(2, 3), content: { markdown: "## no" }, force: true }).code).toBe("wrong_target");
  });
});

describe("cells as an agent names them", () => {
  test("[PROSE-23] reads a table without a header, and a merged cell, as a pipe table with empty places", () => {
    const merged = done(docFrom("|  |  |\n|---|---|\n| a | b |\n| c | d |"), { op: "insert", at: { root: true }, side: "end", content: { text: "" } }).doc;
    const id = String(merged.child(0).attrs.id);
    const now = done(merged, { op: "set", target: { blocks: [id], row: 1, col: 1 }, rowspan: 2 }).doc;
    expect(read(now)).toMatch(/\(row 1 col 1: rowspan=2\)\n\|  \|  \|\n\|---\|---\|\n\| a<br><br>c \| b \|\n\|  \| d \|/u);
  });

  test("[PROSE-23] shows a table in one line of the outline", () => {
    expect(textOf(doc(), { kind: "outline" })).toMatch(/^@\w+ [0-9a-f]{8} \| Item \| Owner \| Due \| \(3 rows\)$/mu);
  });

  test("[PROSE-7] has a hash of what it says, and not of what its columns are called", () => {
    const other = otherColumns();
    expect(other.eq(doc())).toBe(false);
    expect(hashOf(other.children)).toBe(hashOf(doc().children));
  });

  test("[PROSE-24] guards what is written over cells by the hash of the table, but not an empty cell", () => {
    const blank = done(doc(), { op: "delete", target: cells(2, 2), force: true }).doc;
    expect(refused(doc(), { op: "replace", target: cells(2, 2), content: { text: "x" } }).code).toBe("guard_missing");
    expect(read(done(blank, { op: "replace", target: cells(2, 2), content: { text: "x" } }).doc)).toContain("| Ship | x | Fri |");
    const refusal = refused(doc(), { op: "delete", target: cells(2), ifHash: "00000000" });
    expect([refusal.code, refusal.current]).toStrictEqual(["guard_mismatch", expect.stringContaining("| Ship | Ann | Fri |")]);
  });

  test("[PROSE-24] finds quoted words in a cell, and edits them there", () => {
    expect(textOf(doc(), { kind: "search", text: "one" })).toMatch(/^nth 1 @\w+ [0-9a-f]{8} row 3 col 2 one$/u);
    expect(edited({ op: "replace", target: { find: "Fri" }, content: { text: "Sat" } }, { op: "set", target: { find: "Mon" }, color: "red" })).toContain("(row 3 col 3: color=red)\n| Item | Owner | Due |\n|---|:-:|--:|\n| Ship | Ann | Sat |");
  });

});

describe("rows and columns as an agent changes them", () => {
  test("[PROSE-24] styles a row, writes at the end of a cell and adds rows at the end of a table", () => {
    const now = edited(
      { op: "format", target: cells(1), bold: true },
      { op: "insert", at: cells(2, 1), side: "end", content: { text: " it" } },
      { op: "insert", at: { blocks: [tableId()] }, side: "end", content: { markdown: "| Fix | Dan |\n| Go |" } },
    );
    expect(now).toContain("| **Item** | **Owner** | **Due** |");
    expect(now).toContain("| Ship it | Ann | Fri |");
    expect(now).toContain("| Fix | Dan |  |\n| Go |  |  |");
  });

  test("[PROSE-24] deletes a column, and a table without columns", () => {
    expect(edited({ op: "delete", target: cells(undefined, 2), force: true })).toContain("| Item | Due |\n|---|--:|\n| Ship | Fri |");
    const gone = done(doc(), { op: "delete", target: cells(undefined, 1), force: true }, { op: "delete", target: cells(undefined, 2), force: true }, { op: "delete", target: cells(undefined, 3), force: true });
    expect(gone.text).toMatch(/^@gone \w+$/mu);
  });

  test("[PROSE-24] refuses a row too wide for the table, and blocks moved into one", () => {
    expect(refused(doc(), { op: "insert", at: cells(2), side: "after", content: { markdown: "| a | b | c | d |" } }).message).toContain("3 rows and 3 columns");
    expect(refused(doc(), { op: "move", target: { blocks: [String(doc().child(0).attrs.id)] }, at: cells(2, 2), side: "after" }).code).toBe("wrong_target");
  });
});

const styled = (): Node => done(doc(), { op: "set", target: cells(2, 1), colspan: 2 }, { op: "set", target: cells(undefined, 3), width: 120 }, { op: "set", target: cells(3), color: "green" }).doc;

describe("a table written anew as Markdown", () => {
  test("[PROSE-24] keeps its merged cells, fills and widths when its shape stays", () => {
    const now = done(styled(), { op: "replace", target: { blocks: [tableId()] }, content: { markdown: "| Item | Owner | Due |\n|---|:-:|--:|\n| Ship it |  | Fri |\n| Test | Bob | Mon |" }, force: true });
    expect([read(now.doc), now.notices]).toStrictEqual([expect.stringContaining("(col 3: width=120) (row 3: color=green) (row 2 col 1: colspan=2)\n| Item | Owner | Due |\n|---|:-:|--:|\n| Ship it |  | Fri |"), []]);
  });

  test("[PROSE-8] says what it could not keep", () => {
    const now = done(styled(), { op: "replace", target: { blocks: [tableId()] }, content: { markdown: "| Item | Owner |\n|---|---|\n| Ship | Ann |" }, force: true });
    expect(now.notices).toStrictEqual([expect.stringMatching(/^This dropped \(col 3: width=120\), \(row 3: color=green\), \(row 2 col 1: colspan=2\)/u)]);
  });
});

test("[PROSE-24] rows inserted as lines keep every cell of a line, with bars at its ends or not, and a bar that is escaped is a letter", () => {
  const wide = docFrom("| a | b | c |\n|---|---|---|\n| d | e | f |");
  const inserted = done(wide, { op: "insert", at: { blocks: ["a0"], row: 2 }, side: "after", content: { text: "x | y | z\n| p | q \\| r | s\nt" } }).doc;

  expect(textOf(inserted, { kind: "document" }).split("\n").slice(-3)).toStrictEqual(["| x | y | z |", "| p | q \\| r | s |", "| t |  |  |"]);
});
