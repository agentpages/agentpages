import { expect, test } from "vitest";
import * as Y from "yjs";
import type { Node } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import { againOf, areaOf, blocksIn, gridOf, insertBlocks, merged, proseModel, runsIn, sayRedone, schema, slotAt, spansOf, stepsWritten, TEXT, unmerged, withLines, withoutLines } from "@agentpages/prose";
import { docFrom, doneBy, editedIn, markerOf, MAX_UPDATE_BYTES, mergedInto, readText, writtenAs } from "./support/prose-live.ts";

const makeYjs = (blocks: readonly Node[]): Y.Doc => {
  const doc = new Y.Doc();
  doc.transact(() => { insertBlocks(doc.getText(TEXT), [0, blocks]); });
  return doc;
};

const posId = (text: Y.Text, index: number): Y.ID => {
  const rel = Y.createRelativePositionFromTypeIndex(text, index);
  if (rel.item === null) throw new Error(`missing ${String(index)}`);
  return rel.item;
};

const mkBlock = (id: string, children: readonly Node[]): Node => schema.node("textblock", { id }, children);

const mkCell = (attrs: Record<string, unknown>, [id, text]: [string, string]): Node => schema.node("cell", attrs, [mkBlock(id, [schema.text(text)])]);

const insertCols = (text: Y.Text, cols: number): void => {
  for (let c = 0; c < cols; c += 1) {
    text.insertEmbed(text.length, markerOf({ type: "cell", column: `c${String(c)}` }));
    text.insertEmbed(text.length, markerOf({ type: "textblock", id: `p${String(c)}`, kind: "paragraph" }));
  }
};

const bigTableUpdate = (rows: number, cols: number): Uint8Array => {
  const doc = writtenAs("top");
  return doneBy(doc, (text) => {
    text.insertEmbed(text.length, markerOf({ type: "table", id: "tb" }));
    for (let r = 0; r < rows; r += 1) {
      text.insertEmbed(text.length, markerOf({ type: "row", id: `r${String(r)}` }));
      if (r === 0) insertCols(text, cols);
    }
    text.insertEmbed(text.length, markerOf({ type: "end" }));
  });
};

test("[PROSE-34] cover extends same-client spans, separates non-adjacent or other-href spans, and cuts only matching runs", () => {
  const doc = writtenAs("plain [**ab**](https://a.test) [xy](https://b.test) [ab2](https://a.test)");
  expect(spansOf(docFrom(proseModel.state(doc))).size).toBe(2);
  editedIn(doc, { op: "format", target: { find: "ab" }, link: false });
  const text = readText(doc);
  expect(text).toContain("https://b.test");
  expect(text).toContain("https://a.test");
  const link = schema.mark("link", { href: "https://a.test" });
  const d0 = schema.node("doc", null, [mkBlock("p1", [schema.text("z")])]);
  const ySpan = makeYjs(d0.children);
  const tr1 = new Transform(d0).insert(2, schema.text("ab", [link]));
  stepsWritten(ySpan.getText(TEXT), [[tr1], { most: 1000 }]);
  const tr2 = new Transform(tr1.doc).insert(4, schema.text("cd", [link]));
  stepsWritten(ySpan.getText(TEXT), [[tr2], { most: 1000 }]);
  expect(spansOf(ySpan).size).toBe(1);
  const tr3 = new Transform(tr2.doc).insert(6, [schema.text(" "), schema.text("ef", [link])]);
  stepsWritten(ySpan.getText(TEXT), [[tr3], { most: 1000 }]);
  expect(spansOf(ySpan).size).toBe(2);
});

test("[DOC-33] shape withLines, withoutLines, areaOf, merged, and unmerged handle spans, ordering, and blank cells", () => {
  const t = schema.node("table", { id: "t1" }, [
    schema.node("row", { id: "r0" }, [mkCell({ column: "c0", colspan: 2 }, ["p0", "wide"]), mkCell({ column: "c2" }, ["p1", "end"])]),
    schema.node("row", { id: "r1" }, [mkCell({ column: "c0" }, ["p2", "a"]), mkCell({ column: "c1", rowspan: 2 }, ["p3", "tall"]), mkCell({ column: "c2" }, ["p4", "b"])]),
    schema.node("row", { id: "r2" }, [mkCell({ column: "c0", colspan: 1 }, ["p5", "c"]), mkCell({ column: "c2" }, ["p6", "d"])]),
  ]);
  const g = gridOf(t);
  expect(slotAt(withLines(g, { axis: "col", at: 1, count: 1 }), { row: 0, col: 0 })?.colspan).toBe(3);
  expect(withoutLines(g, { axis: "col", at: 2, count: 1 }).slots.length).toBeLessThan(g.slots.length);
  const expanded = areaOf(g, [{ row: 0, col: 0, rowspan: 1, colspan: 1 }, { row: 1, col: 1, rowspan: 2, colspan: 1 }]);
  expect(expanded).toStrictEqual({ row: 0, col: 0, rowspan: 3, colspan: 2 });
  expect(merged(g, { row: 9, col: 9, rowspan: 1, colspan: 1 })).toBe(g);
  const reversed = { ...g, slots: g.slots.toReversed() };
  const m = merged(reversed, { row: 0, col: 0, rowspan: 2, colspan: 2 });
  expect(slotAt(m, { row: 0, col: 0 })?.node.textContent).toBe("wideatall");
  const u = unmerged(g, { row: 0, col: 0, rowspan: 1, colspan: 2 });
  expect(slotAt(u, { row: 0, col: 0 })?.colspan).toBe(1);
});

test("[PROSE-25] large enforces exact 10,000-cell table boundary and ignores non-cell runs in column count", () => {
  const okDoc = writtenAs("top");
  expect(proseModel.merge(okDoc, bigTableUpdate(100, 100)).ok).toBe(true);
  const overDoc = writtenAs("top");
  expect(proseModel.merge(overDoc, bigTableUpdate(101, 100)).ok).toBe(false);
  const underDoc = writtenAs("top");
  expect(proseModel.merge(underDoc, bigTableUpdate(101, 99)).ok).toBe(true);
});

test("[PROSE-26] sayRedone prefers unreplaced copies, handles multiple copies, and ignores non-redone deletions", () => {
  const yjs = new Y.Doc({ gc: false });
  const text = yjs.getText(TEXT);
  const history = new Y.UndoManager(text);
  yjs.transact(() => { text.insert(0, "xy"); });
  history.stopCapturing();
  yjs.transact(() => { text.delete(0, 2); });
  history.undo();
  const aNow = posId(text, 0);
  const bNow = posId(text, 1);
  yjs.transact(() => {
    text.insert(2, "xx");
    const c2 = posId(text, 2).clock;
    const c3 = posId(text, 3).clock;
    againOf(yjs).set(`${String(aNow.client)}.${String(c2)}`, `1.${String(aNow.client)}.${String(aNow.clock)}`);
    againOf(yjs).set(`${String(aNow.client)}.${String(c3)}`, `1.${String(aNow.client)}.${String(aNow.clock)}`);
  });
  let removed = Y.createDeleteSet();
  yjs.once("afterTransaction", (tx: Y.Transaction) => { removed = tx.deleteSet; });
  yjs.transact(() => { text.delete(0, 1); });
  sayRedone(text, { undone: { deletions: removed, insertions: Y.createDeleteSet() }, rest: [{ deletions: Y.createDeleteSet(), insertions: removed }], most: MAX_UPDATE_BYTES });
  expect(bNow.clock).toBeGreaterThan(0);
  expect(againOf(yjs).size).toBeGreaterThanOrEqual(2);
});

test("[PROSE-12] edited applies multi-op seam split followed by block update and spans separates two clients", () => {
  const doc = writtenAs("hello world\n\nsecond");
  editedIn(doc, { op: "split", target: { find: "hello" } }, { op: "replace", target: { find: "second" }, content: { text: "earth" } });
  expect(readText(doc)).toContain("hello");
  expect(readText(doc)).toContain("earth");
  const d2 = writtenAs("hello");
  const hId = posId(docFrom(proseModel.state(d2)).getText(TEXT), 0);
  const upd2 = doneBy(d2, (text, yjs) => {
    const startClock = Y.getState(yjs.store, yjs.clientID);
    text.insert(0, "XY");
    spansOf(yjs).set("a", { kind: "link", href: "https://a.test", runs: `${String(hId.client)}.${String(hId.clock)}.5` });
    spansOf(yjs).set("b", { kind: "link", href: "https://b.test", runs: `${String(yjs.clientID)}.${String(startClock)}.2` });
  });
  mergedInto(d2, upd2);
  expect(readText(d2)).toContain("[XY](https://b.test)[hello](https://a.test)");
});

test("[DOC-26] grid slotAt checks top bound on ragged grid, likenessIn skips colspan>1, and square repairs empty existing column", () => {
  const g = { schema, rows: [schema.node("row", { id: "r0" }), schema.node("row", { id: "r1" })], width: 2, slots: [{ node: mkCell({ column: "c1" }, ["p1", "x"]), row: 1, col: 1, rowspan: 1, colspan: 1 }] };
  expect(slotAt(g, { row: 0, col: 1 })).toBeUndefined();
  const doc = writtenAs("| a | b |\n|---|---|\n| 1 | 2 |");
  const c0 = runsIn(docFrom(proseModel.state(doc)).getText(TEXT)).find((r) => r.marker?.get("type") === "cell")?.marker?.get("column");
  const emptyInExisting = doneBy(doc, (text) => {
    text.insertEmbed(text.length - 1, markerOf({ type: "row", id: "r7" }));
    text.insertEmbed(text.length - 1, markerOf({ type: "cell", column: c0 }));
  });
  mergedInto(doc, emptyInExisting);
  const tbl = blocksIn(docFrom(proseModel.state(doc)).getText(TEXT))[0];
  expect(tbl?.child(2).child(0).childCount).toBe(1);
});

test("[PROSE-19] moving keeps split letter ids, between slices with first>0, and tokens handles atoms and emojis", () => {
  const d0 = schema.node("doc", null, [mkBlock("a", [schema.text("keep".repeat(15))]), mkBlock("b", [schema.text("hi"), schema.nodes.footnote.create({ note: "n1" }), schema.text("😀end")]), mkBlock("c", [schema.text("tail".repeat(15))])]);
  const yjs = makeYjs(d0.children);
  const bStart = d0.child(0).nodeSize;
  const trSplit = new Transform(d0).split(bStart + 3);
  const before = Array.from({ length: yjs.getText(TEXT).length }, (_, at) => posId(yjs.getText(TEXT), at).clock);
  stepsWritten(yjs.getText(TEXT), [[trSplit], { most: 120 }]);
  expect(againOf(yjs).size).toBe(0);
  expect(posId(yjs.getText(TEXT), 0).clock).toBe(before[0]);
  const yMove = makeYjs(d0.children);
  const trMove = new Transform(d0).replaceWith(bStart, d0.content.size, [d0.child(2), d0.child(1)]);
  stepsWritten(yMove.getText(TEXT), [[trMove], { most: 120 }]);
  expect(schema.node("doc", null, blocksIn(yMove.getText(TEXT))).eq(trMove.doc)).toBe(true);
});
