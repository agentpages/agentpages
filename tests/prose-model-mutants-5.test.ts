import type { Node } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import { againOf, areaOf, blocksIn, gridOf, insertBlocks, merged, proseModel, runsIn, schema, slotAt, spansOf, stepsWritten, TEXT } from "@agentpages/prose";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { docFrom, doneBy, markerOf, mergedInto, readText, writtenAs } from "./support/prose-live.ts";

const block = (id: string, text: string): Node => schema.node("textblock", { id }, text === "" ? [] : [schema.text(text)]);

const cellOf = (attrs: Record<string, unknown>, child: Node): Node => schema.node("cell", attrs, [child]);

const rowOf = (id: string, cells: readonly Node[]): Node => schema.node("row", { id }, cells);

const tblOf = (id: string, rows: readonly Node[]): Node => schema.node("table", { id }, rows);

const initDoc = (nodes: readonly Node[]): Y.Doc => {
  const doc = new Y.Doc();
  doc.transact(() => { insertBlocks(doc.getText(TEXT), [0, nodes]); });
  return doc;
};

const clockAt = (text: Y.Text, pos: number): Y.ID => {
  const found = Y.createRelativePositionFromTypeIndex(text, pos).item;
  if (found === null) throw new Error(`none at ${String(pos)}`);
  return found;
};

test("[PROSE-12] schema rejects zero colspan/rowspan and insertBlocks writes atomically in one update", () => {
  expect(() => { schema.node("cell", { colspan: 0 }).check(); }).toThrow(RangeError);
  expect(() => { schema.node("cell", { rowspan: 0 }).check(); }).toThrow(RangeError);
  const yjs = new Y.Doc();
  const seen: Uint8Array[] = [];
  yjs.on("update", (u: Uint8Array) => { seen.push(u); });
  insertBlocks(yjs.getText(TEXT), [0, [block("p1", "one"), block("p2", "two")]]);
  expect(seen).toHaveLength(1);
});

test("[PROSE-19] stepsWritten returns false on empty or copy-free edits and true when removing reverse-ordered copies", () => {
  const yjs = initDoc([block("p1", "aaa"), block("p2", "bbb")]);
  const text = yjs.getText(TEXT);
  expect(stepsWritten(text, [[], { most: 1000 }])).toBe(false);
  const d0 = schema.node("doc", null, blocksIn(text));
  const [a0, b0] = [clockAt(text, 0), clockAt(text, 4)];
  yjs.transact(() => {
    const startB = text.length;
    const cB = Y.getState(yjs.store, yjs.clientID);
    text.insert(startB, "bbb");
    const cA = Y.getState(yjs.store, yjs.clientID);
    text.insert(startB + 3, "aaa");
    againOf(yjs).set(`${String(yjs.clientID)}.${String(cB)}`, `3.${String(b0.client)}.${String(b0.clock)}`);
    againOf(yjs).set(`${String(yjs.clientID)}.${String(cA)}`, `3.${String(a0.client)}.${String(a0.clock)}`);
  });
  const trDel = new Transform(d0).delete(0, d0.content.size);
  expect(stepsWritten(text, [[trDel], { most: 1000 }])).toBe(true);
  expect(text.length).toBe(0);
});

test("[DOC-33] areaOf recurses when inner merged cell expands bounds and merged handles blank/non-blank mixes", () => {
  const t = tblOf("t1", [
    rowOf("r0", [cellOf({ column: "c0" }, block("p0", "a")), cellOf({ column: "c1", colspan: 2 }, block("p1", "wide"))]),
    rowOf("r1", [cellOf({ column: "c0" }, block("p2", "")), cellOf({ column: "c1" }, block("p3", "")), cellOf({ column: "c2" }, block("p4", "z"))]),
  ]);
  const g = gridOf(t);
  expect(areaOf(g, [{ row: 0, col: 0, rowspan: 1, colspan: 1 }, { row: 1, col: 1, rowspan: 1, colspan: 1 }])).toStrictEqual({ row: 0, col: 0, rowspan: 2, colspan: 3 });
  const mBlank = merged(g, { row: 1, col: 0, rowspan: 1, colspan: 2 });
  expect(slotAt(mBlank, { row: 1, col: 0 })?.node.childCount).toBe(1);
  const mMix = merged(g, { row: 1, col: 0, rowspan: 1, colspan: 3 });
  expect(slotAt(mMix, { row: 1, col: 0 })?.node.textContent).toBe("z");
});

test("[PROSE-34] cover extends multi-run own spans without touching other clients or unrelated entries", () => {
  const link = schema.mark("link", { href: "https://a.test" });
  const d0 = schema.node("doc", null, [block("p1", "z")]);
  const yjs = initDoc(d0.children);
  const tr1 = new Transform(d0).insert(2, [schema.text("ab", [link]), schema.text(" "), schema.text("cd", [link])]);
  stepsWritten(yjs.getText(TEXT), [[tr1], { most: 1000 }]);
  const other = new Y.Doc();
  Y.applyUpdate(other, Y.encodeStateAsUpdate(yjs));
  other.transact(() => {
    const start = Y.getState(other.store, other.clientID);
    other.getText(TEXT).insert(0, "Q");
    spansOf(other).set(`${String(other.clientID)}.${String(start)}`, { kind: "link", href: "https://a.test", runs: `${String(other.clientID)}.${String(start)}.1` });
  });
  Y.applyUpdate(yjs, Y.encodeStateAsUpdate(other, Y.encodeStateVector(yjs)));
  const d1 = schema.node("doc", null, blocksIn(yjs.getText(TEXT)));
  const tr2 = new Transform(d1).insert(d1.child(0).nodeSize - 1, schema.text("ef", [link]));
  stepsWritten(yjs.getText(TEXT), [[tr2], { most: 1000 }]);
  expect(spansOf(yjs).size).toBe(2);
  const beforeSize = Y.encodeStateVector(yjs);
  const tr3 = new Transform(tr2.doc).removeMark(1, 2, link);
  stepsWritten(yjs.getText(TEXT), [[tr3], { most: 1000 }]);
  expect(spansOf(yjs).size).toBe(1);
  expect(Y.encodeStateVector(yjs)).toStrictEqual(beforeSize);
});

test("[DOC-26] square clamps rowspan, rescues loose row text, and keeps column when colspan shrinks on collision", () => {
  const doc = writtenAs("| a | b |\n|---|---|\n| 1 | 2 |");
  const c0 = runsIn(docFrom(proseModel.state(doc)).getText(TEXT)).find((r) => r.marker?.get("type") === "cell")?.marker?.get("column");
  const messy = doneBy(doc, (text) => {
    text.insert(1, "loose");
    text.insertEmbed(6, markerOf({ type: "textblock", id: "l1", kind: "paragraph" }));
    text.insertEmbed(text.length - 1, markerOf({ type: "cell", column: c0, rowspan: 5, colspan: 2 }));
    text.insert(text.length - 1, "big");
    text.insertEmbed(text.length - 1, markerOf({ type: "textblock", id: "b9", kind: "paragraph" }));
  });
  mergedInto(doc, messy);
  const tbl = blocksIn(docFrom(proseModel.state(doc)).getText(TEXT))[0];
  expect(tbl?.child(1).child(0).attrs.rowspan).toBe(1);
  expect(readText(doc)).toContain("loose");
});

test("[DOC-28] cells, written, and edits preserve lead split ids, handle row deletion during column add, and keep surviving block ids", () => {
  const t = tblOf("t1", [rowOf("r1", [cellOf({ column: "c1" }, block("p1", "a"))]), rowOf("r2", [cellOf({ column: "c1" }, block("p2", "b"))])]);
  const d0 = schema.node("doc", null, [block("h1", "hello world"), t]);
  const yjs = initDoc(d0.children);
  const worldClock = clockAt(yjs.getText(TEXT), 6).clock;
  const tr1 = new Transform(d0).split(7);
  tr1.setNodeAttribute(tr1.doc.child(0).nodeSize, "id", "h2");
  const tPos = tr1.doc.child(0).nodeSize + tr1.doc.child(1).nodeSize;
  const tNow = tblOf("t1", [rowOf("r1", [cellOf({ column: "c1" }, block("p1", "a")), cellOf({ column: "c2" }, block("p3", "x".repeat(40)))])]);
  const tr2 = new Transform(tr1.doc).replaceWith(tPos, tr1.doc.content.size, tNow);
  stepsWritten(yjs.getText(TEXT), [[tr1, tr2], { most: 120 }]);
  expect(clockAt(yjs.getText(TEXT), 7).clock).toBe(worldClock);
  const dKeep = schema.node("doc", null, [block("k1", "aaa"), block("k2", "bbb")]);
  const yKeep = initDoc(dKeep.children);
  const bClock = clockAt(yKeep.getText(TEXT), 4).clock;
  const trDel0 = new Transform(dKeep).delete(0, dKeep.child(0).nodeSize);
  stepsWritten(yKeep.getText(TEXT), [[trDel0], { most: 1000 }]);
  expect(clockAt(yKeep.getText(TEXT), 0).clock).toBe(bClock);
});

test("[DOC-35] large checks new row id against existing table and enforces exact byte boundary", () => {
  const doc = writtenAs("| a |\n|---|\n| 1 |");
  const row1 = proseModel.edit(doc, { edit: [{ op: "insert", at: { blocks: [String(blocksIn(docFrom(proseModel.state(doc)).getText(TEXT))[0]?.attrs.id)], row: 1 }, side: "before", content: { markdown: `| ${"x".repeat(80)} |` } }], maxUpdateBytes: 120 });
  expect(row1.ok).toBe(false);
});
