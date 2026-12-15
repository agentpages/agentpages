import { blocksIn, proseModel, runsIn, TEXT } from "@agentpages/prose";
import type { Node } from "prosemirror-model";
import { describe, expect, test } from "vitest";
import type * as Y from "yjs";
import { docFrom, doneBy, kept, type Kept, mergedInto } from "./support/prose-live.ts";
import { cell, END, type Parts, partsPut, rowPart, TABLE } from "./support/table-parts.ts";

const PARAGRAPH = { type: "textblock" };

/** A cell of a column with a word in it. */
const said = (column: string, word: string): Parts => [cell(column), word, PARAGRAPH];

/** A cell of a column that says its size. */
const sized = (column: string, spans: Record<string, number>): Parts => [{ ...cell(column), ...spans }, "wide", PARAGRAPH];

const documentWith = (...parts: Parts[]): Kept => {
  const document = kept();
  mergedInto(document, doneBy(document, (text) => { partsPut(text, [TABLE, ...parts.flat(), END]); }));
  return document;
};

const spanOf = ({ rowspan, colspan }: Node["attrs"]): string => (rowspan === 1 && colspan === 1 ? "" : ` ${String(rowspan)}x${String(colspan)}`);

/** A cell as its column, what each of its blocks says, and how many rows and columns it is in, when those are more than one. */
const cellShown = ({ attrs, children }: Node): string => `${String(attrs.column)}: ${children.map(({ textContent }) => textContent).join("/")}${spanOf(attrs)}`;

/** What a document holds: its tables as rows of cells, and what its other blocks say. */
const shown = (document: Kept): unknown[] =>
  blocksIn(docFrom(proseModel.state(document)).getText(TEXT)).map((block) => (block.type.name === "table" ? block.children.map((row) => row.children.map(cellShown)) : block.textContent));

const table = (...parts: Parts[]): unknown[] => shown(documentWith(...parts));

describe("what is written where a table has no cell for it", () => {
  test("[PROSE-25] what stands in a row without cells goes into the last cell of the last row that has one", () => {
    expect(table([rowPart("r1")], said("c1", "a"), said("c2", "b"), [rowPart("r2"), rowPart("r3"), "x", PARAGRAPH])).toStrictEqual([
      [["c1: a", "c2: b/x"], ["c1: ", "c2: "], ["c1: ", "c2: "]],
    ]);
  });

  test("[PROSE-25] a cell that is there twice has the words of both once, and no empty line of either", () => {
    expect(table([rowPart("r1")], [cell("c1"), PARAGRAPH, cell("c2"), PARAGRAPH], said("c1", "x"), [PARAGRAPH], said("c1", "y"))).toStrictEqual([[["c1: ", "c2: x/y"]]]);
  });

  test("[PROSE-25] an empty cell keeps the block that it has", () => {
    const document = documentWith([rowPart("r1"), cell("c1"), { ...PARAGRAPH, id: "mine1" }], said("c2", "a"), said("c2", "b"));
    const [whole] = blocksIn(docFrom(proseModel.state(document)).getText(TEXT));

    expect(shown(document)).toStrictEqual([[["c1: ", "c2: a/b"]]]);
    expect(whole?.firstChild?.firstChild?.firstChild?.attrs.id).toBe("mine1");
  });
});

describe("the columns of a table", () => {
  test("[PROSE-25] a column that only a later row has stands after the one that is before it there", () => {
    expect(table([rowPart("r1")], said("c1", "a"), said("c2", "b"), said("c3", "c"), [rowPart("r2")], said("c3", "d"), said("c4", "e"), [rowPart("r3")], said("c1", "f"), said("c2", "g"), said("c4", "h"))).toStrictEqual([
      [["c1: a", "c2: b", "c3: c", "c4: "], ["c1: ", "c2: ", "c3: d", "c4: e"], ["c1: f", "c2: g", "c3: ", "c4: h"]],
    ]);
  });

  test("[PROSE-25] cells that name no column are in those of the cells below them, and the others stay in the column they name", () => {
    expect(table([rowPart("r1")], said("c2", "a"), said("c1", "b"), [rowPart("r2"), { type: "cell" }, "c", PARAGRAPH, { type: "cell" }, "d", PARAGRAPH, rowPart("r3")], said("c1", "e"), said("c2", "f"))).toStrictEqual([
      [["c2: a", "c1: b"], ["c2: d", "c1: c"], ["c2: f", "c1: e"]],
    ]);
  });

  test("[PROSE-25] a new cell above one that is in two columns is in the first of them", () => {
    expect(table([rowPart("r1")], said("c2", "a"), said("c3", "b"), [rowPart("r2")], sized("c1", { colspan: 2 }))).toStrictEqual([[["c1: ", "c2: a", "c3: b"], ["c1: wide 1x2", "c3: "]]]);
  });
});

describe("cells that want more room than there is", () => {
  const FULL = [[rowPart("r2")], said("c1", "d"), said("c2", "e"), said("c3", "f")];

  test.each<{ what: string; parts: Parts[]; rows: string[][] }>([
    { what: "as far as the next cell", parts: [sized("c1", { colspan: 3 }), said("c3", "c"), ...FULL], rows: [["c1: wide 1x2", "c3: c"], ["c1: d", "c2: e", "c3: f"]] },
    { what: "as far as the last column", parts: [said("c1", "a"), sized("c2", { colspan: 3 }), ...FULL], rows: [["c1: a", "c2: wide 1x2"], ["c1: d", "c2: e", "c3: f"]] },
    { what: "as far as the last row", parts: [sized("c1", { rowspan: 3 }), said("c2", "b"), [rowPart("r2")], said("c2", "e")], rows: [["c1: wide 2x1", "c2: b"], ["c2: e"]] },
    {
      what: "no row down where one of its places is taken",
      parts: [said("c1", "a"), said("c2", "b"), [rowPart("r2")], sized("c1", { colspan: 2, rowspan: 2 }), [rowPart("r3")], said("c2", "e")],
      rows: [["c1: a", "c2: b"], ["c1: wide 1x2"], ["c1: ", "c2: e"]],
    },
    {
      what: "over no place that a cell before it took",
      parts: [said("c1", "a"), sized("c2", { rowspan: 2 }), [rowPart("r2")], sized("c1", { colspan: 2 })],
      rows: [["c1: a", "c2: wide 2x1"], ["c1: wide"]],
    },
  ])("[PROSE-25] a merged cell goes $what", ({ parts, rows }) => {
    expect(table([rowPart("r1")], ...parts)).toStrictEqual([rows]);
  });
});

/** Takes a cell of a row out of a text, with the one block in it. */
const takeOut = (text: Y.Text, [row, column]: [string, string]): void => {
  const runs = runsIn(text);
  const rowAt = runs.findIndex(({ marker }) => marker?.get("id") === row);
  const at = runs.findIndex(({ marker }, place) => place > rowAt && marker?.get("column") === column);
  const [from, to] = [at, at + 2].map((place) => runs[place]?.start ?? text.length);
  text.delete(from ?? 0, (to ?? 0) - (from ?? 0));
};

const ROWS = ["r1", "r2", "r3", "r4"];

/** A table of some rows of two columns, where someone took out the cells of the second column in some, and changed more. */
const changed = (rows: number, { gone, more = () => {} }: { gone: string[]; more?: (text: Y.Text) => void }): unknown[] => {
  const document = documentWith(...ROWS.slice(0, rows).flatMap((id) => [[rowPart(id)], said("c1", `${id}a`), said("c2", `${id}b`)]));
  mergedInto(document, doneBy(document, (text) => {
    gone.forEach((row) => { takeOut(text, [row, "c2"]); });
    more(text);
  }));
  return shown(document);
};

/** Puts parts before the end of the table. */
const atEnd = (text: Y.Text, parts: Parts): void => {
  text.delete(text.length - 1, 1);
  partsPut(text, [...parts, END]);
};

const threeRowsAdded = (text: Y.Text): void => { atEnd(text, ["n1", "n2", "n3"].flatMap((id) => [[rowPart(id)], said("c1", id)].flat())); };

const firstWidened = (text: Y.Text): void => { runsIn(text).find(({ marker }) => marker?.get("type") === "cell")?.marker?.set("colspan", 2); };

const firstTakenOut = (text: Y.Text): void => { takeOut(text, ["r1", "c1"]); };

describe("a column that someone removed while another person added a row", () => {
  test("[PROSE-25] is removed when half of the rows that were there have no cell in it, and its words go beside it", () => {
    expect(changed(4, { gone: ["r1", "r2"] })).toStrictEqual([[["c1: r1a"], ["c1: r2a"], ["c1: r3a/r3b"], ["c1: r4a/r4b"]]]);
  });

  test("[PROSE-25] stays when fewer have none", () => {
    expect(changed(3, { gone: ["r1"] })).toStrictEqual([[["c1: r1a", "c2: "], ["c1: r2a", "c2: r2b"], ["c1: r3a", "c2: r3b"]]]);
  });

  test("[PROSE-25] stays when the rows without a cell in it are new", () => {
    expect(changed(3, { gone: ["r1"], more: threeRowsAdded })).toStrictEqual([
      [["c1: r1a", "c2: "], ["c1: r2a", "c2: r2b"], ["c1: r3a", "c2: r3b"], ["c1: n1", "c2: "], ["c1: n2", "c2: "], ["c1: n3", "c2: "]],
    ]);
  });

  test("[PROSE-25] stays when a row that was there has just got a cell in it", () => {
    expect(changed(2, { gone: [], more: (text) => { atEnd(text, said("c3", "new")); } })).toStrictEqual([[["c1: r1a", "c2: r1b", "c3: "], ["c1: r2a", "c2: r2b", "c3: new"]]]);
  });

  test("[PROSE-25] stays when a merged cell had to shrink, for that one may have had its place", () => {
    expect(changed(2, { gone: ["r2"], more: firstWidened })).toStrictEqual([[["c1: r1a", "c2: r1b"], ["c1: r2a", "c2: "]]]);
    expect(changed(2, { gone: ["r2"] })).toStrictEqual([[["c1: r1a/r1b"], ["c1: r2a"]]]);
  });

  test("[PROSE-25] stays when every column would go", () => {
    expect(changed(2, { gone: ["r2"], more: firstTakenOut })).toStrictEqual([[["c1: ", "c2: r1b"], ["c1: r2a", "c2: "]]]);
  });
});
