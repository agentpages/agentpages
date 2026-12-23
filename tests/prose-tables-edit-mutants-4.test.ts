import { expect, test } from "vitest";
import { Transform } from "prosemirror-transform";
import type { Node } from "prosemirror-model";
import { blocksIn, parseMarkdown, proseModel, runsIn, schema, stepsWritten, tooLargeOf, yjsOf } from "@agentpages/prose";
import { done, refused, sampleTableDoc, textOf as readProse } from "./support/prose.ts";
import { doneBy, kept, readText, save, worked } from "./support/prose-live.ts";
import { bullet, cell, END, type Parts, partsPut, rowPart, TABLE, textOf } from "./support/table-parts.ts";

const readDoc = (doc: Node): string => readProse(doc, { kind: "document" });
const tableIdOf = (doc: Node): string => String(doc.child(1).attrs.id);
const insertRowAfter = (doc: Node, markdown: string): Node =>
  done(doc, { op: "insert", at: { blocks: [tableIdOf(doc)], row: 2 }, side: "after", content: { markdown } }).doc;

const mergedParts = (parts: Parts): string => {
  const store = kept();
  save(store, worked(proseModel.merge(store, { update: doneBy(store, (text) => { partsPut(text, parts); }), by: { id: "user" } })));
  return readText(store);
};

const para = (id: string): Record<string, unknown> => ({ type: "textblock", id });

const row = (id: string, cells: Node[]): Node => schema.nodes.row.create({ id }, cells);

const textCell = (column: string, texts: string[]): Node =>
  schema.nodes.cell.create(
    { column },
    texts.map((text, at) => schema.nodes.textblock.create({ id: `${column}p${String(at)}` }, text === "" ? [] : [schema.text(text)])),
  );

const docOf = (text: Parameters<typeof blocksIn>[0]): Node => schema.node("doc", null, blocksIn(text));

const cellNode = (column: string, { text, id }: { text: string; id: string }): Node =>
  schema.nodes.cell.create({ column }, [schema.nodes.textblock.create({ id }, [schema.text(text)])]);

const tableWithRows = (rows: Node[]): Node => schema.nodes.table.create({ id: "t1" }, rows);

const cutRowspan = (text: Parameters<typeof runsIn>[0]): void => {
  const runs = runsIn(text);
  const firstC1 = runs.find(({ marker }) => marker?.get("type") === "cell" && marker.get("column") === "c1");
  const lastC2 = runs.findLast(({ marker }) => marker?.get("type") === "cell" && marker.get("column") === "c2");
  const endRun = runs.findLast(({ marker }) => marker?.get("type") === "end");
  firstC1?.marker?.set("rowspan", 2);
  if (lastC2 !== undefined && endRun !== undefined) text.delete(lastC2.start, endRun.start - lastC2.start);
};

const hasUnderlineMark = (node: Node | undefined): boolean => {
  let found = false;
  node?.descendants((child) => {
    if (child.marks.some((mark) => mark.type === schema.marks.underline)) found = true;
  });
  return found;
};

test("[DOC-56] [PROSE-25] squaring keeps loose row text, clamps bottom rowspan, and keeps columns when rowspan is cut", () => {
  const looseText = mergedParts([TABLE, rowPart("r1"), cell("c1"), "keep", { type: "row" }, cell("c2"), "orphan", END]);
  expect(looseText).toContain("keep");
  expect(looseText).toContain("orphan");

  const clamped = mergedParts([TABLE, rowPart("r1"), cell("c1"), "top", rowPart("r2"), { type: "cell", column: "c1", rowspan: 2 }, "bot", END]);
  expect(clamped).toContain("top");
  expect(clamped).toContain("bot");
  expect(clamped).not.toContain("rowspan=2");

  const store = kept();
  save(
    store,
    worked(
      proseModel.merge(
        store,
        {
          update: doneBy(store, (text) => {
            partsPut(text, [TABLE, rowPart("r1"), cell("c1"), "a", cell("c2"), "b", rowPart("r2"), cell("c1"), "c", cell("c2"), "d", END]);
          }),
          by: { id: "user" },
        },
      ),
    ),
  );
  save(store, worked(proseModel.merge(store, { update: doneBy(store, cutRowspan), by: { id: "user" } })));
  const cut = readText(store);
  expect(cut).toContain("| a | b |");
  expect(cut).toContain("| c |  |");
});

test("[DOC-28] [DOC-32] table row content parses trailing blocks, escaped pipes, and indented rows", () => {
  const doc = sampleTableDoc();
  const id = tableIdOf(doc);

  const withTrailing = insertRowAfter(doc, "| A | B | C |\n|---|---|---|\n| 1 | 2 | 3 |\n\nExtra");
  expect(readDoc(withTrailing)).toContain("Extra");

  const escaped = done(doc, {
    op: "replace",
    target: { blocks: [id], row: 2 },
    content: { markdown: String.raw`| a \| b | c | d |` },
    force: true,
  }).doc;
  expect(readDoc(escaped)).toContain(String.raw`| a \| b | c | d |`);

  const indented = insertRowAfter(doc, "| A | B | C |\n  | 1 | 2 | 3 |");
  expect(readDoc(indented)).toContain("| 1 | 2 | 3 |");
});

test("[PROSE-1] [PROSE-16] toggles keep text before unclosed summary, nested list columns, and pending directives", () => {
  const unclosed = parseMarkdown("<details>\ntext <summary>open\n</details>");
  expect(unclosed.blocks.map((block) => block.textContent)).toContain("text <summary>open");

  const nested = parseMarkdown("<details>\n<summary>T</summary>\n1. outer\n  - inner\n</details>");
  const inner = nested.blocks.find((block) => block.textContent === "inner");
  expect(inner?.attrs.depth).toBe(2);

  const pending = parseMarkdown("<details>\n<summary>T</summary>\n::pending[write summary]\n</details>");
  const placeholder = pending.blocks.find((block) => block.type.name === "pending");
  expect(placeholder?.attrs.intent).toBe("write summary");

  const decl = parseMarkdown("<!A <u>hello<!A </u>");
  expect(decl.blocks[0]?.textContent).toContain("hello");
  expect(hasUnderlineMark(decl.blocks[0])).toBe(false);
});

test("[DOC-33] [DOC-35] replacing between table and paragraph, inline footnote insert, external fragment, and non-footnote ref", () => {
  const doc = sampleTableDoc();
  const id = tableIdOf(doc);
  const paraId = String(doc.child(0).attrs.id);

  const paraToTable = done(doc, { op: "replace", target: { blocks: [paraId] }, content: { markdown: "| X |\n|---|\n| 1 |" }, force: true }).doc;
  expect(paraToTable.child(0).type.name).toBe("table");

  const tableToPara = done(doc, { op: "replace", target: { blocks: [id] }, content: { markdown: "Plain" }, force: true }).doc;
  expect(tableToPara.child(1).type.name).toBe("textblock");
  expect(tableToPara.child(1).textContent).toBe("Plain");

  const base = schema.node("doc", null, [schema.nodes.textblock.create({ id: "abcde" }, [schema.text("Hello world")])]);
  const baseId = String(base.child(0).attrs.id);
  const noted = done(base, { op: "insert", at: { blocks: [baseId] }, side: "end", content: { markdown: "[^1]\n\n[^1]: Note body" } });
  expect(noted.doc.child(0).childCount).toBe(2);
  expect(noted.doc.child(1).attrs.kind).toBe("footnote");

  const external = done(base, { op: "insert", at: { blocks: [baseId] }, side: "after", content: { markdown: "[docs](https://example.com/page#section)" } });
  expect(external.notices).toStrictEqual([]);

  const badNote = done(base, { op: "insert", at: { blocks: [baseId] }, side: "after", content: { markdown: `See [^${baseId}]` } });
  expect(badNote.notices.some((notice) => notice.includes(`There is no footnote ${baseId}`))).toBe(true);
});

test("[DOC-29] [DOC-32] [DOC-33] cell set preserves color, rejects overlapping rowspan cuts, and ignores width on spanned cell", () => {
  const doc = sampleTableDoc();
  const id = tableIdOf(doc);

  const colored = done(doc, { op: "set", target: { blocks: [id], row: 2, col: 2 }, color: "yellow" }).doc;
  const aligned = done(colored, { op: "set", target: { blocks: [id], row: 2, col: 2 }, align: "right" }).doc;
  expect(readDoc(aligned)).toContain("color=yellow");
  expect(readDoc(aligned)).toContain("align=right");

  const spanned = done(doc, { op: "set", target: { blocks: [id], row: 2, col: 1 }, rowspan: 2 }).doc;
  const cut = refused(spanned, { op: "set", target: { blocks: [id], row: 1, col: 1 }, rowspan: 2 });
  expect(cut.code).toBe("wrong_target");
  expect(cut.message).toContain("cuts another merged cell");

  const wide = done(doc, { op: "set", target: { blocks: [id], row: 2, col: 1 }, colspan: 2 }).doc;
  const sized = done(wide, { op: "set", target: { blocks: [id], row: 2, col: 1 }, width: 120, color: "green" }).doc;
  expect(sized.child(1).child(0).child(0).attrs.width).toBeNull();
});

test("[PROSE-19] [PROSE-46] single-row cell delete and insert stay whole when checking size", () => {
  const long = "x".repeat(90);
  const textDel = textOf([TABLE, rowPart("r1"), cell("c1"), "a", para("b1"), cell("c2"), long, para("b2"), long, para("b3"), END]);
  const delEdit = new Transform(docOf(textDel));
  delEdit.replaceWith(0, delEdit.doc.content.size, tableWithRows([row("r1", [cellNode("c1", { text: "a", id: "b1" })])]));
  expect(tooLargeOf(textDel, [[delEdit], 150])).toBeDefined();

  const textIns = textOf([TABLE, rowPart("r1"), cell("c1"), "a", para("b1"), END]);
  const insEdit = new Transform(docOf(textIns));
  insEdit.replaceWith(0, insEdit.doc.content.size, tableWithRows([row("r1", [cellNode("c1", { text: "a", id: "b1" }), textCell("c2", [long, long])])]));
  expect(tooLargeOf(textIns, [[insEdit], 150])).toBeDefined();
});

test("[PROSE-19] [PROSE-46] table column swap refuses partial move and new table beside edited paragraph splits by rows", () => {
  const long = "m".repeat(70);
  const swapText = textOf([TABLE, rowPart("r1"), cell("c1"), long, para("b1"), cell("c2"), long, para("b2"), rowPart("r2"), cell("c1"), long, para("b3"), cell("c2"), long, para("b4"), END]);
  const swapEdit = new Transform(docOf(swapText));
  const swapped = tableWithRows([
    row("r1", [cellNode("c2", { text: long, id: "b2" }), cellNode("c1", { text: long, id: "b1" })]),
    row("r2", [cellNode("c2", { text: long, id: "b4" }), cellNode("c1", { text: long, id: "b3" })]),
  ]);
  swapEdit.replaceWith(0, swapEdit.doc.content.size, swapped);
  expect(tooLargeOf(swapText, [[swapEdit], 500])).toBeDefined();

  const newTableText = textOf(["old", bullet("p1")]);
  const newTableEdit = new Transform(docOf(newTableText));
  const freshRows = Array.from({ length: 4 }, (_, at) => row(`r${String(at)}`, [cellNode("c1", { text: "z".repeat(30), id: `b${String(at)}` })]));
  newTableEdit.replaceWith(0, newTableEdit.doc.content.size, [schema.nodes.textblock.create({ id: "p1", kind: "bullet" }, [schema.text("new")]), tableWithRows(freshRows)]);
  expect(tooLargeOf(newTableText, [[newTableEdit], 1500])).toBeUndefined();
});

const txForColumnAdd = (most: number): number => {
  const text = textOf([TABLE, rowPart("r1"), cell("c1"), "a", para("b1"), rowPart("r2"), cell("c1"), "b", para("b2"), END]);
  const tr = new Transform(docOf(text));
  tr.replaceWith(
    0,
    tr.doc.content.size,
    tableWithRows([
      row("r1", [cellNode("c1", { text: "a", id: "b1" }), cellNode("c2", { text: "c".repeat(40), id: "b3" })]),
      row("r2", [cellNode("c1", { text: "b", id: "b2" }), cellNode("c2", { text: "d".repeat(40), id: "b4" })]),
    ]),
  );
  let txCount = 0;
  yjsOf(text).on("afterTransaction", () => {
    txCount += 1;
  });
  stepsWritten(text, [[tr], { most }]);
  return txCount;
};

test("[PROSE-19] [PROSE-46] column edit at exact byte limit writes in one transaction without column staging", () => {
  expect(txForColumnAdd(1238)).toBe(1);
  expect(txForColumnAdd(1237)).toBeGreaterThan(1);
});

test("[PROSE-19] [PROSE-46] column staging rejects deleted trailing block, duplicate keys, colspan>1 delete, and keeps multi-block cells", () => {
  const long = "q".repeat(60);
  const trailText = textOf([TABLE, rowPart("r1"), cell("c1"), "a", para("b1"), rowPart("r2"), cell("c1"), "b", para("b2"), END, "tail", para("p9")]);
  const trailEdit = new Transform(docOf(trailText));
  trailEdit.replaceWith(
    0,
    trailEdit.doc.content.size,
    tableWithRows([
      row("r1", [cellNode("c1", { text: "a", id: "b1" }), cellNode("c2", { text: long, id: "b3" })]),
      row("r2", [cellNode("c1", { text: "b", id: "b2" }), cellNode("c2", { text: long, id: "b4" })]),
    ]),
  );
  stepsWritten(trailText, [[trailEdit], { most: 500 }]);
  expect(blocksIn(trailText)).toHaveLength(1);

  const dupText = textOf([TABLE, rowPart("r1"), cell("c1"), "a", para("b1"), rowPart("r2"), cell("c1"), "b", para("b2"), END, "one", para("dup"), "two", para("dup")]);
  const dupEdit = new Transform(docOf(dupText));
  dupEdit.replaceWith(0, dupEdit.doc.content.size, [
    tableWithRows([
      row("r1", [cellNode("c1", { text: "a", id: "b1" }), cellNode("c2", { text: long, id: "b3" })]),
      row("r2", [cellNode("c1", { text: "b", id: "b2" }), cellNode("c2", { text: long, id: "b4" })]),
    ]),
    schema.nodes.textblock.create({ id: "dup" }, [schema.text("one")]),
  ]);
  stepsWritten(dupText, [[dupEdit], { most: 500 }]);
  expect(blocksIn(dupText)).toHaveLength(2);
});

test("[PROSE-19] [PROSE-46] column staging rejects colspan>1 deletion and preserves multi-block cells in added column", () => {
  const long = "k".repeat(70);
  const tailRows = Array.from({ length: 7 }, (_, at) => [
    rowPart(`r${String(at + 2)}`),
    cell("c1"),
    "b",
    para(`a${String(at)}`),
    cell("c2"),
    long,
    para(`b${String(at)}`),
    cell("c3"),
    long,
    para(`c${String(at)}`),
  ]).flat();
  const spanText = textOf([TABLE, rowPart("r1"), cell("c1"), "a", para("a0x"), { type: "cell", column: "c2", colspan: 2 }, long, para("b0x"), ...tailRows, END]);
  const spanEdit = new Transform(docOf(spanText));
  const keptRows = [row("r1", [cellNode("c1", { text: "a", id: "a0x" })]), ...Array.from({ length: 7 }, (_, at) => row(`r${String(at + 2)}`, [cellNode("c1", { text: "b", id: `a${String(at)}` })]))];
  spanEdit.replaceWith(0, spanEdit.doc.content.size, tableWithRows(keptRows));
  expect(tooLargeOf(spanText, [[spanEdit], 700])).toBeDefined();

  const multiText = textOf([TABLE, rowPart("r1"), cell("c1"), "a", para("b1"), rowPart("r2"), cell("c1"), "b", para("b2"), END]);
  const multiEdit = new Transform(docOf(multiText));
  const expected = tableWithRows([
    row("r1", [cellNode("c1", { text: "a", id: "b1" }), textCell("c2", [long])]),
    row("r2", [cellNode("c1", { text: "b", id: "b2" }), textCell("c2", [long, long])]),
  ]);
  multiEdit.replaceWith(0, multiEdit.doc.content.size, expected);
  stepsWritten(multiText, [[multiEdit], { most: 600 }]);
  expect(blocksIn(multiText)[0]?.toJSON()).toStrictEqual(expected.toJSON());
});
