import type { Node } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import { againOf, areaOf, blocksIn, gridOf, insertBlocks, merged, proseModel, runsIn, sayRedone, schema, slotAt, spansOf, stepsWritten, TEXT, tooLargeOf } from "@agentpages/prose";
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

const againCount = (yjs: Y.Doc): number =>
  [...againOf(yjs).values()].reduce<number>((sum, value) => sum + Number(String(value).split(".")[0]), 0);

const stackItemAt = (um: Y.UndoManager, index: number): { deletions: Y.Transaction["deleteSet"]; insertions: Y.Transaction["deleteSet"] } => {
  const item = um.undoStack[index];
  if (item === undefined) throw new Error(`no stack item at ${String(index)}`);
  return item;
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
  const md = `| a |\n|---|\n| 1 |\n\n| ${"y".repeat(400)} |\n|---|\n| 2 |`;
  const op = { op: "replace" as const, target: { find: "a" }, content: { markdown: "x".repeat(300) } };
  const names = { me: "", people: [], enums: [], tabs: [] };
  expect(proseModel.edit(writtenAs(md), { edit: { ops: [op], names }, by: { id: "agent" }, maxUpdateBytes: 1292 })).toMatchObject({ ok: false, refusal: { code: "row_too_large" } });
  expect(proseModel.edit(writtenAs(md), { edit: { ops: [op], names }, by: { id: "agent" }, maxUpdateBytes: 1293 }).ok).toBe(true);
  const doc = writtenAs("| a |\n|---|\n| 1 |");
  const row1 = proseModel.edit(doc, { edit: [{ op: "insert", at: { blocks: [String(blocksIn(docFrom(proseModel.state(doc)).getText(TEXT))[0]?.attrs.id)], row: 1 }, side: "before", content: { markdown: `| ${"x".repeat(80)} |` } }], by: { id: "agent" }, maxUpdateBytes: 120 });
  expect(row1.ok).toBe(false);
});

test("[DOC-26] [PROSE-19] table end keys distinguish tables and table moves record around markers only in single saves", () => {
  const t1 = tblOf("t1", [rowOf("r1", [cellOf({ column: "c1" }, block("p1", "a"))])]);
  const t2 = tblOf("t2", [rowOf("r2", [cellOf({ column: "c2" }, block("p2", "b"))])]);
  const dRep = schema.node("doc", null, [t1]);
  const yRep = initDoc(dRep.children);
  stepsWritten(yRep.getText(TEXT), [[new Transform(dRep).replaceWith(0, dRep.content.size, t2)], { most: 1000 }]);
  expect(againOf(yRep).size).toBe(0);
  const p = block("p0", "keep");
  const dMove = schema.node("doc", null, [t1, p]);
  const trMove = new Transform(dMove).delete(0, t1.nodeSize).insert(p.nodeSize, t1);
  const [yOne, yMany] = [initDoc(dMove.children), initDoc(dMove.children)];
  stepsWritten(yOne.getText(TEXT), [[trMove], { most: 10000 }]);
  stepsWritten(yMany.getText(TEXT), [[trMove], { most: 300 }]);
  expect(againCount(yOne)).toBe(6);
  expect(againCount(yMany)).toBe(4);
});

test("[PROSE-19] [LIVE-18] moved edited blocks pair only unchanged edges, mark moved as uncut, and drop same-marker roundtrips", () => {
  const d0 = schema.node("doc", null, [block("p1", "axb"), block("p2", "q")]);
  const y0 = initDoc(d0.children);
  const tr0 = new Transform(d0).delete(0, d0.child(0).nodeSize).insert(d0.child(1).nodeSize, block("p1", "ayzb"));
  stepsWritten(y0.getText(TEXT), [[tr0], { most: 1000 }]);
  expect(againCount(y0)).toBe(3);
  const yBig = initDoc(d0.children);
  const trBig = new Transform(d0).delete(0, d0.child(0).nodeSize).insert(d0.child(1).nodeSize, block("p1", `a${"y".repeat(200)}b`));
  expect(tooLargeOf(yBig.getText(TEXT), [[trBig], 250])).toBe("block");
  const d1 = schema.node("doc", null, [block("p0", "keep")]);
  const y1 = initDoc(d1.children);
  const tr1 = new Transform(d1).insert(d1.content.size, block("p1", "abc"));
  tr1.replaceWith(d1.content.size + 1, d1.content.size + 4, schema.text("xyz"));
  tr1.delete(d1.content.size, tr1.doc.content.size);
  stepsWritten(y1.getText(TEXT), [[tr1], { most: 1000 }]);
  expect(againOf(y1).size).toBe(0);
});

test("[PROSE-19] [LIVE-18] survived and between track replaced tails, shifted duplicates, and block boundaries", () => {
  const d0 = schema.node("doc", null, [block("p0", "x"), block("p1", "same")]);
  const y0 = initDoc(d0.children);
  const trA = new Transform(d0).replaceWith(0, d0.content.size, block("p0", "x".repeat(100)));
  const trB = new Transform(trA.doc).insert(trA.doc.content.size, block("p1", "same"));
  stepsWritten(y0.getText(TEXT), [[trA, trB], { most: 200 }]);
  expect(againCount(y0)).toBeGreaterThan(0);
  const p0Long = block("p0", "a".repeat(60));
  const d1 = schema.node("doc", null, [p0Long, block("p1", "b"), block("p0", "c")]);
  const y1 = initDoc(d1.children);
  const cClock1 = clockAt(y1.getText(TEXT), y1.getText(TEXT).length - 2).clock;
  const trShift = new Transform(d1).delete(0, p0Long.nodeSize).insert(0, block("pN", "n".repeat(60)));
  trShift.insert(trShift.doc.child(0).nodeSize + trShift.doc.child(1).nodeSize, p0Long);
  stepsWritten(y1.getText(TEXT), [[trShift], { most: 200 }]);
  expect(clockAt(y1.getText(TEXT), y1.getText(TEXT).length - 2).clock).toBe(cClock1);
  const d2 = schema.node("doc", null, [block("p0", "a"), block("p1", "b".repeat(60)), block("p2", "x"), block("p1", "c")]);
  const y2 = initDoc(d2.children);
  const cClock2 = clockAt(y2.getText(TEXT), y2.getText(TEXT).length - 2).clock;
  const trMid = new Transform(d2).delete(d2.child(0).nodeSize, d2.child(0).nodeSize + d2.child(1).nodeSize);
  trMid.insert(trMid.doc.child(0).nodeSize + trMid.doc.child(1).nodeSize, d2.child(1));
  stepsWritten(y2.getText(TEXT), [[trMid], { most: 200 }]);
  expect(clockAt(y2.getText(TEXT), y2.getText(TEXT).length - 2).clock).toBe(cClock2);
});

test("[PROSE-19] [LIVE-18] sayRedone ignores un-redone deletions and prefers unreplaced standing copies", () => {
  const y0 = initDoc([block("p1", "abc")]);
  const t0 = y0.getText(TEXT);
  const um0 = new Y.UndoManager(t0);
  y0.transact(() => { t0.delete(0, 1); });
  sayRedone(t0, { undone: stackItemAt(um0, 0), rest: [], most: 1000 });
  expect(againOf(y0).size).toBe(0);
  const y1 = initDoc([block("p1", "a")]);
  const t1 = y1.getText(TEXT);
  const c0 = clockAt(t1, 0);
  const um1 = new Y.UndoManager(t1, { captureTimeout: 0 });
  y1.transact(() => { t1.insert(1, "a"); });
  const c1 = clockAt(t1, 1);
  againOf(y1).set(`${String(y1.clientID)}.${String(c1.clock)}`, `1.${String(c0.client)}.${String(c0.clock)}`);
  y1.transact(() => { t1.insert(2, "a"); });
  const c2 = clockAt(t1, 2);
  againOf(y1).set(`${String(y1.clientID)}.${String(c2.clock)}`, `1.${String(c1.client)}.${String(c1.clock)}`);
  y1.transact(() => { t1.delete(0, 1); });
  const [s1, s2, s3] = [stackItemAt(um1, 0), stackItemAt(um1, 1), stackItemAt(um1, 2)];
  um1.undo();
  const c3 = clockAt(t1, 0);
  sayRedone(t1, { undone: s3, rest: [s1, s2], most: 1000 });
  expect(againOf(y1).get(`${String(y1.clientID)}.${String(c3.clock)}`)).toBe(`1.${String(c2.client)}.${String(c2.clock)}`);
});

test("[PROSE-34] cover leaves another client's overlapping span clocks intact when unlinking", () => {
  const link = schema.mark("link", { href: "https://a.test" });
  const [yA, yB] = [new Y.Doc(), new Y.Doc()];
  yA.clientID = 1;
  yB.clientID = 2;
  yA.transact(() => {
    yA.getText(TEXT).insert(0, "hello");
    yA.getText(TEXT).insertEmbed(5, markerOf({ type: "textblock", id: "p1", kind: "paragraph" }));
    spansOf(yA).set("1.0", { kind: "link", href: "https://a.test", runs: "1.0.5" });
  });
  yB.transact(() => {
    yB.getText(TEXT).insert(0, "world");
    yB.getText(TEXT).insertEmbed(5, markerOf({ type: "textblock", id: "p2", kind: "paragraph" }));
    spansOf(yB).set("2.0", { kind: "link", href: "https://a.test", runs: "2.0.5" });
  });
  Y.applyUpdate(yA, Y.encodeStateAsUpdate(yB));
  const d = schema.node("doc", null, blocksIn(yA.getText(TEXT)));
  const startA = d.child(0).nodeSize + 1;
  stepsWritten(yA.getText(TEXT), [[new Transform(d).removeMark(startA, startA + 5, link)], { most: 1000 }]);
  expect(spansOf(yA).size).toBe(1);
});
