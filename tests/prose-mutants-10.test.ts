import * as Y from "yjs";
import { expect, test } from "vitest";
import { Transform } from "prosemirror-transform";
import type { Node } from "prosemirror-model";
import { againOf, blocksIn, insertBlocks, isHolder, proseModel, runsIn, schema, startOf, stepsWritten, TEXT } from "@agentpages/prose";
import { docFrom, doneBy, idAt, keyOf, mergedInto, writtenAs } from "./support/prose-live.ts";

const twoRowTable = (): Node =>
  schema.node("table", { id: "t1", header: true }, [
    schema.node("row", { id: "r1" }, [schema.node("cell", { column: "c1" }, [schema.node("textblock", { id: "p1" }, [schema.text("a")])])]),
    schema.node("row", { id: "r2" }, [schema.node("cell", { column: "c1" }, [schema.node("textblock", { id: "p2" }, [schema.text("b")])])]),
  ]);

const countUpdates = (most: number): number => {
  const yjs = new Y.Doc();
  const text = yjs.getText(TEXT);
  const para = schema.node("textblock", { id: "p0" }, [schema.text("top")]);
  const doc = schema.node("doc", null, [para]);
  insertBlocks(text, [0, doc.children]);
  let updates = 0;
  yjs.on("update", () => {
    updates += 1;
  });
  const tr = new Transform(doc).insert(doc.content.size, twoRowTable());
  stepsWritten(text, [[tr], { most }]);
  return updates;
};

test("[LIVE-12] [LIVE-18] [PROSE-46] whole-row writes pack into the same transaction when remaining budget matches exactly", () => {
  const exact = 1690;
  expect([countUpdates(exact), countUpdates(exact - 1)]).toStrictEqual([1, 2]);
});

test("[DOC-7] [DOC-15] footnote blocks are treated as holders", () => {
  expect(isHolder(schema.node("textblock", { id: "fn1", kind: "footnote" }))).toBe(true);
});

const lastCellMarker = (text: Y.Text): Y.Map<unknown> | undefined =>
  runsIn(text)
    .map(({ marker }) => marker)
    .findLast((marker): marker is Y.Map<unknown> => marker !== null && marker.get("type") === "cell");

test("[DOC-27] [PROSE-46] squaring a merged table clamps a lower row cell rowspan to remaining rows", () => {
  const doc = writtenAs("| a |\n|---|\n| b |");
  const update = doneBy(doc, (text) => {
    lastCellMarker(text)?.set("rowspan", 2);
  });
  mergedInto(doc, update);
  const [table] = blocksIn(docFrom(proseModel.state(doc)).getText(TEXT));
  expect(table?.child(1).child(0).attrs.rowspan).toBe(1);
});

test("[LIVE-18] [PROSE-19] moving a table across multiple saves does not record again-entries for the table marker", () => {
  const yjs = new Y.Doc();
  const text = yjs.getText(TEXT);
  const table = twoRowTable();
  const para = schema.node("textblock", { id: "p9" }, [schema.text("stay")]);
  const doc = schema.node("doc", null, [table, para]);
  insertBlocks(text, [0, doc.children]);
  const tr = new Transform(doc).delete(0, table.nodeSize).insert(para.nodeSize, table);
  stepsWritten(text, [[tr], { most: 1200 }]);
  expect(blocksIn(text).map((node) => node.type.name)).toStrictEqual(["textblock", "table"]);
  expect(againOf(yjs).has(keyOf(idAt(text, startOf([para]))))).toBe(false);
  expect(againOf(yjs).size).toBeGreaterThan(0);
});

test("[LIVE-18] [PROSE-19] inserting a block, editing its leading letter, and deleting it in one batch records no move", () => {
  const yjs = new Y.Doc();
  const text = yjs.getText(TEXT);
  const keep = schema.node("textblock", { id: "p0" }, [schema.text("keep")]);
  const doc = schema.node("doc", null, [keep]);
  insertBlocks(text, [0, doc.children]);
  const added = schema.node("textblock", { id: "p1" }, [schema.text("ab")]);
  const tr1 = new Transform(doc).insert(0, added);
  const tr2 = new Transform(tr1.doc).insert(1, schema.text("x"));
  const tr3 = new Transform(tr2.doc).delete(0, tr2.doc.child(0).nodeSize);
  stepsWritten(text, [[tr1, tr2, tr3], { most: Infinity }]);
  expect(blocksIn(text).map((node) => node.textContent)).toStrictEqual(["keep"]);
  expect(againOf(yjs).size).toBe(0);
});
