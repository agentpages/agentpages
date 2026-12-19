import * as Y from "yjs";
import { expect, test } from "vitest";
import { ReplaceAroundStep, Transform } from "prosemirror-transform";
import { type Node, Slice } from "prosemirror-model";
import { blocksIn, gridOf, groupsIn, insertBlocks, parseMarkdown, printMarkdown, proseModel, schema, slotAt, startOf, stepsWritten, TEXT, withLines } from "@agentpages/prose";
import { editedIn, idAt, idsOf, type Kept, keyOf, letterIds, markerOf, MAX_UPDATE_BYTES, readText, writtenAs } from "./support/prose-live.ts";

const firstId = (document: Kept): string => idsOf(document)[0] ?? "";

const hashAt = (document: Kept, at = 0): string =>
  [...readText(document, "outline").matchAll(/^@\w+ ([0-9a-f]{8})/gmu)].slice(1)[at]?.[1] ?? "";

const tableNode = (): Node =>
  schema.node("table", { id: "t1", header: true }, [
    schema.node("row", { id: "r1" }, [
      schema.node("cell", { column: "c1", align: "right", width: 120 }, [schema.node("textblock", { id: "p1" }, [schema.text("a")])]),
    ]),
  ]);

test("[DOC-26] [DOC-27] table markers without any cell are not grouped as a table", () => {
  const text = new Y.Doc().getText(TEXT);
  for (const [at, attrs] of [[0, { type: "table", id: "t1" }], [1, { type: "row", id: "r1" }], [2, { type: "end" }]] as const) {
    text.insertEmbed(at, markerOf(attrs));
  }
  expect(groupsIn(text)).toHaveLength(3);
  expect(blocksIn(text).map((node) => node.type.name)).toStrictEqual(["end", "end", "end"]);
});

test("[DOC-28] [DOC-32] markdown tables split spaced self-closing breaks into blocks, keep partially blank headers, and print cell breaks", () => {
  const [table] = parseMarkdown("| h |  |\n|---|---|\n| one<br />- two | three |").blocks;
  expect([table?.attrs.header, table?.childCount]).toStrictEqual([true, 2]);
  const cell = table?.child(1).child(0);
  expect(cell?.children.map((node) => [String(node.attrs.kind), node.textContent])).toStrictEqual([
    ["paragraph", "one"],
    ["bullet", "two"],
  ]);
  expect(printMarkdown(parseMarkdown("| h |\n|---|\n| first<br />second |").blocks)).toContain("first<br>second");
});

test("[PROSE-19] [LIVE-18] ReplaceAroundStep ending right after a table preserves following block letter identities", () => {
  const table = tableNode();
  const para = schema.node("textblock", { id: "p2" }, [schema.text("keep")]);
  const doc = schema.node("doc", null, [table, para]);
  const yjs = new Y.Doc();
  const text = yjs.getText(TEXT);
  insertBlocks(text, [0, doc.children]);
  const offset = startOf([table]);
  const keepIds = [0, 1, 2, 3].map((at) => keyOf(idAt(text, offset + at)));
  const tr = new Transform(doc).step(new ReplaceAroundStep(0, doc.content.size, table.nodeSize, doc.content.size, Slice.empty, 0));
  stepsWritten(text, [[tr], { most: Infinity }]);
  expect(blocksIn(text).map((node) => node.textContent)).toStrictEqual(["keep"]);
  expect([0, 1, 2, 3].map((at) => keyOf(idAt(text, at)))).toStrictEqual(keepIds);
});

test("[DOC-27] [DOC-28] withLines copies column identity to new blank cells", () => {
  const grown = withLines(gridOf(tableNode()), { axis: "row", at: 1, count: 1 });
  expect(slotAt(grown, { row: 1, col: 0 })?.node.attrs.column).toBe("c1");
});

test("[DOC-28] [DOC-33] inserting a piped row trims trailing empty cells, and table batch reach allows insert beside delete while rejecting overlapping edits", () => {
  const doc = writtenAs("| p | q |\n|---|---|\n| r | s |");
  const tableId = firstId(doc);
  editedIn(doc, { op: "insert", at: { blocks: [tableId], row: 2 }, side: "after", content: { markdown: "| x | y |" } });
  expect(readText(doc)).toContain("| x | y |");

  const tableHash = hashAt(doc);
  const runBatch = (ops: unknown[]): ReturnType<typeof proseModel.edit> =>
    proseModel.edit(doc, { edit: { ops, names: { me: "", people: [], enums: [], tabs: [] } }, by: { id: "agent" }, maxUpdateBytes: MAX_UPDATE_BYTES });
  expect(runBatch([
    { op: "insert", at: { blocks: [tableId], col: 1 }, side: "after", content: { text: "m\nn\no" } },
    { op: "delete", target: { blocks: [tableId], row: 1 }, ifHash: tableHash },
  ]).ok).toBe(true);

  expect(runBatch([
    { op: "replace", target: { blocks: [tableId], row: 1, col: 1 }, content: { text: "one" }, ifHash: tableHash },
    { op: "replace", target: { blocks: [tableId], row: 1, col: 1 }, content: { text: "two" }, ifHash: tableHash },
  ])).toMatchObject({ ok: false, refusal: { code: "overlap" } });
});

test("[PROSE-33] [LIVE-18] replacing a table cell with markdown diffs its text and preserves unchanged middle letter identities", () => {
  const doc = writtenAs("| A keep B |\n|---|\n| z |");
  const [tableId = ""] = idsOf(doc);
  const keepIds = letterIds(doc, 3).slice(2, 6);
  editedIn(doc, { op: "replace", target: { blocks: [tableId], row: 1, col: 1 }, content: { markdown: "X keep Y" }, ifHash: hashAt(doc) });
  expect(letterIds(doc, 3).slice(2, 6)).toStrictEqual(keepIds);
});
