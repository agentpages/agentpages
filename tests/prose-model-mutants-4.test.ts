import { expect, test } from "vitest";
import * as Y from "yjs";
import type { Node } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import { againOf, areaOf, blocksIn, gridOf, insertBlocks, LOOK, merged, proseModel, runsIn, sayRedone, schema, slotAt, spansOf, stepsWritten, TEXT, tooLargeOf, unmerged, withLines, withoutLines } from "@agentpages/prose";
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
  expect(proseModel.merge(okDoc, { update: bigTableUpdate(100, 100), by: { id: "agent" } }).ok).toBe(true);
  const overDoc = writtenAs("top");
  expect(proseModel.merge(overDoc, { update: bigTableUpdate(101, 100), by: { id: "agent" } }).ok).toBe(false);
  const underDoc = writtenAs("top");
  expect(proseModel.merge(underDoc, { update: bigTableUpdate(101, 99), by: { id: "agent" } }).ok).toBe(true);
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
  expect(againOf(yjs).size).toBe(2);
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

const keyOf = ({ client, clock }: Y.ID): string => `${String(client)}.${String(clock)}`;
const dsOf = (ids: readonly Y.ID[]): Y.Transaction["deleteSet"] =>
  Y.mergeDeleteSets(ids.map(({ client, clock }) => {
    const tmp = new Y.Doc(); tmp.clientID = client; tmp.getText("x").insert(0, "a".repeat(clock + 1));
    let one = Y.createDeleteSet(); tmp.once("afterTransaction", (tx: Y.Transaction) => { one = tx.deleteSet; }); tmp.getText("x").delete(clock, 1); return one;
  }));
const secondRowStart = (text: Y.Text): number => runsIn(text).filter((r) => r.marker?.get("type") === "row")[1]?.start ?? 0;
const runCountOf = (entry: unknown): number => (typeof entry === "object" && entry !== null && "runs" in entry ? String(entry.runs).split(" ").length : 0);
const setLink = (yjs: Y.Doc, [key, runs]: [string, string]): void => { yjs.transact(() => { spansOf(yjs).set(key, { kind: "link", href: "https://a.test", runs }); }); };
const writeSteps = (yjs: Y.Doc, tr: Transform): void => { stepsWritten(yjs.getText(TEXT), [[tr], { most: 1000 }]); };
const docOf = (yjs: Y.Doc): Node => schema.node("doc", null, blocksIn(yjs.getText(TEXT)));

const setupRedone = (): { yjs: Y.Doc; text: Y.Text; r: Y.ID; d1: Y.ID; d2: Y.ID; now1: Y.ID; now2: Y.ID; del: Y.Transaction["deleteSet"] } => {
  const yjs = new Y.Doc({ gc: false });
  const [text, um] = [yjs.getText(TEXT), new Y.UndoManager(yjs.getText(TEXT))];
  yjs.transact(() => { text.insert(0, "aaa"); });
  const [r, d1, d2] = [posId(text, 0), posId(text, 1), posId(text, 2)];
  yjs.transact(() => { againOf(yjs).set(keyOf(d1), `1.${keyOf(r)}`); againOf(yjs).set(keyOf(d2), `1.${keyOf(r)}`); });
  um.stopCapturing();
  let deleted = Y.createDeleteSet();
  yjs.once("afterTransaction", (tx: Y.Transaction) => { deleted = tx.deleteSet; });
  yjs.transact(() => { text.delete(1, 2); });
  um.undo();
  return { yjs, text, r, d1, d2, now1: posId(text, 1), now2: posId(text, 2), del: deleted };
};

test("[PROSE-19] fitted sizes 2-char deletes, tokens merges graphemes and checks table marker names, paired tracks middle edits, survived and written preserve blocks", () => {
  const dFit = schema.node("doc", null, [mkBlock("p1", [schema.text("z")]), mkBlock("p2", [schema.text("ab")])]);
  const [yFit, updates]: [Y.Doc, Uint8Array[]] = [makeYjs(dFit.children), []];
  yFit.on("update", (u: Uint8Array) => { updates.push(u); });
  stepsWritten(yFit.getText(TEXT), [[new Transform(dFit).delete(1, 2).delete(3, 5)], { most: 660 }]);
  expect(updates).toHaveLength(1);
  expect(blocksIn(makeYjs([mkBlock("p1", [schema.text("e", [schema.mark("bold")]), schema.text("\u0301")])]).getText(TEXT))[0]?.childCount).toBe(1);
  const dT = schema.node("doc", null, [schema.node("table", { id: "t1" }, [schema.node("row", { id: "r1" }, [mkCell({ column: "c1" }, ["p1", "a"])])])]);
  const yT = makeYjs(dT.children);
  const t1Clock = posId(yT.getText(TEXT), 0).clock;
  writeSteps(yT, new Transform(dT).setNodeAttribute(0, "id", "t2"));
  expect(posId(yT.getText(TEXT), 0).clock).not.toBe(t1Clock);
  const dP = schema.node("doc", null, [mkBlock("p1", [schema.text("ab")]), mkBlock("p2", [schema.text("y".repeat(60))])]);
  const yP = makeYjs(dP.children);
  stepsWritten(yP.getText(TEXT), [[new Transform(dP).replaceWith(0, dP.content.size, [dP.child(1), mkBlock("p1", [schema.text("aXb")])])], { most: 200 }]);
  expect([againOf(yP).has(keyOf(posId(yP.getText(TEXT), 62))), againOf(yP).has(keyOf(posId(yP.getText(TEXT), 63)))]).toStrictEqual([false, true]);
  const dS = schema.node("doc", null, [mkBlock("dup", [schema.text("keep")]), mkBlock("dup", [schema.text("x".repeat(60))]), mkBlock("p2", [schema.text("y".repeat(60))])]);
  expect(tooLargeOf(makeYjs(dS.children).getText(TEXT), [[new Transform(dS).replaceWith(dS.child(0).nodeSize, dS.content.size, [dS.child(2), dS.child(1)])], 250])).toBe("block");
  const tW0 = schema.node("table", { id: "t1" }, [schema.node("row", { id: "r1" }, [mkCell({ column: "c1" }, ["p1", "hello"])]), schema.node("row", { id: "r2" }, [mkCell({ column: "c1" }, ["p2", "world"])])]);
  const tW1 = schema.node("table", { id: "t1" }, [schema.node("row", { id: "r2" }, [schema.node("cell", { column: "c1" }, [mkBlock("p1", [schema.text("hello")]), mkBlock("p2", [schema.text("world")])])])]);
  const [dW, yW] = [schema.node("doc", null, [tW0]), makeYjs([tW0])];
  const helloClock = posId(yW.getText(TEXT), 3).clock;
  stepsWritten(yW.getText(TEXT), [[new Transform(dW).replaceWith(0, dW.content.size, tW1)], { most: 100 }]);
  expect(posId(yW.getText(TEXT), 3).clock).toBe(helloClock);
});

test("[PROSE-25] brought handles loose text before cell marker, unread skips deleted spans, repair passes random, LOOK is look, and spans isolates overlapping client clocks", () => {
  const docB = writtenAs("| a |\n|---|\n| 1 |");
  const r1At = secondRowStart(docFrom(proseModel.state(docB)).getText(TEXT));
  mergedInto(docB, doneBy(docB, (t) => { t.insert(r1At, "x"); t.insertEmbed(r1At + 1, markerOf({ type: "cell", column: "c_new" })); t.insert(r1At + 2, "b"); t.insertEmbed(r1At + 3, markerOf({ type: "textblock", id: "pn", kind: "paragraph" })); }));
  expect(blocksIn(docFrom(proseModel.state(docB)).getText(TEXT))[0]?.child(0).childCount).toBe(2);
  const docU = writtenAs("hi");
  expect([proseModel.merge(docU, { update: doneBy(docU, (_t, yjs) => { spansOf(yjs).set("k", "bad"); spansOf(yjs).delete("k"); }), by: { id: "user" } }).ok, LOOK, proseModel.merge(docU, { update: doneBy(docU, (_t, yjs) => { yjs.getMap("look").set("bad", 1); }), by: { id: "user" } }).ok]).toStrictEqual([true, "look", false]);
  const past = new Y.Doc();
  past.getText(TEXT).insert(0, "loose");
  expect(proseModel.restore(writtenAs("now"), [Y.encodeStateAsUpdate(past)])).not.toBeNull();
  const docSp = writtenAs("plain end");
  const pId = posId(docFrom(proseModel.state(docSp)).getText(TEXT), 0);
  mergedInto(docSp, doneBy(docSp, (t, yjs) => { const n = pId.clock + 2; t.insert(0, "Q".repeat(n)); spansOf(yjs).set("a", { kind: "link", href: "https://a.test", runs: `${String(pId.client)}.${String(pId.clock + 6)}.3` }); spansOf(yjs).set("b", { kind: "link", href: "https://b.test", runs: `${String(yjs.clientID)}.0.${String(n)}` }); }));
  expect(readText(docSp)).toContain("plain [end](https://a.test)");
});

test("[PROSE-34] cover separates clients in cut and isNext, tolerates GC items, filters own entries, and slices runs on extend", () => {
  const link = schema.mark("link", { href: "https://a.test" });
  const y1 = makeYjs([mkBlock("p1", [schema.text("ab")])]);
  const c1 = posId(y1.getText(TEXT), 0);
  setLink(y1, [`${String(y1.clientID)}.0`, `${String(c1.client)}.${String(c1.clock)}.2`]);
  const y2 = new Y.Doc();
  y2.clientID = y1.clientID + 1;
  Y.applyUpdate(y2, Y.encodeStateAsUpdate(y1));
  y2.transact(() => { y2.getText(TEXT).insert(0, "cd"); spansOf(y2).set(`${String(y2.clientID)}.0`, { kind: "link", href: "https://a.test", runs: `${String(y2.clientID)}.0.2` }); });
  Y.applyUpdate(y1, Y.encodeStateAsUpdate(y2, Y.encodeStateVector(y1)));
  writeSteps(y1, new Transform(docOf(y1)).removeMark(1, 3, link));
  expect(blocksIn(y1.getText(TEXT))[0]?.lastChild?.marks).toHaveLength(1);
  const yGc = makeYjs([mkBlock("p1", [schema.text("z")])]);
  const cG = Y.getState(yGc.store, yGc.clientID);
  yGc.transact(() => { const m = new Y.Map(); yGc.getMap("r").set("k", m); yGc.getText(TEXT).insert(1, "a"); m.set("x", 1); yGc.getText(TEXT).insert(2, "b"); });
  yGc.transact(() => { yGc.getMap("r").delete("k"); });
  setLink(yGc, [`${String(yGc.clientID)}.0`, `${String(yGc.clientID)}.${String(cG + 1)}.1`]);
  writeSteps(yGc, new Transform(docOf(yGc)).addMark(3, 4, link));
  expect(spansOf(yGc).size).toBe(1);
  const dAdj = schema.node("doc", null, [mkBlock("p1", [schema.text("abcd")])]);
  const [yAdj, yOwn, yC] = [makeYjs(dAdj.children), makeYjs(dAdj.children), makeYjs([mkBlock("p1", [schema.text("ab")])])];
  const tAdj1 = new Transform(dAdj).addMark(1, 3, link);
  writeSteps(yAdj, tAdj1); writeSteps(yAdj, new Transform(tAdj1.doc).addMark(3, 5, link));
  const c0 = posId(yOwn.getText(TEXT), 0);
  setLink(yOwn, [`${String(yOwn.clientID + 1)}.0`, `${String(c0.client)}.${String(c0.clock)}.2`]);
  writeSteps(yOwn, new Transform(docOf(yOwn)).addMark(3, 5, link));
  setLink(yC, [`${String(yC.clientID)}.0`, `${String(yC.clientID + 9)}.0.${String(posId(yC.getText(TEXT), 0).clock)}`]);
  writeSteps(yC, new Transform(docOf(yC)).addMark(1, 3, link));
  expect([spansOf(yAdj).size, spansOf(yOwn).size, spansOf(yC).size]).toStrictEqual([1, 2, 2]);
});

test("[PROSE-34] cover extended checks only first new run, only last existing run, and preserves middle and trailing runs", () => {
  const link = schema.mark("link", { href: "https://a.test" });
  const [y77, yO] = [makeYjs([mkBlock("p1", [schema.text("ab")])]), new Y.Doc()];
  yO.clientID = y77.clientID + 1;
  Y.applyUpdate(yO, Y.encodeStateAsUpdate(y77));
  yO.transact(() => { yO.getText(TEXT).insert(0, "X"); });
  Y.applyUpdate(y77, Y.encodeStateAsUpdate(yO, Y.encodeStateVector(y77)));
  const t77a = new Transform(docOf(y77)).addMark(2, 3, link);
  writeSteps(y77, t77a); writeSteps(y77, new Transform(t77a.doc).addMark(1, 2, link).addMark(3, 4, link));
  const [d80, d81] = [schema.node("doc", null, [mkBlock("p1", [schema.text("abcdefg")])]), schema.node("doc", null, [mkBlock("p1", [schema.text("0123456789")])])];
  const [y80, y81] = [makeYjs(d80.children), makeYjs(d81.children)];
  const [t80a, t81a] = [new Transform(d80).addMark(1, 3, link).addMark(6, 8, link), new Transform(d81).addMark(1, 2, link).addMark(3, 4, link).addMark(5, 6, link)];
  writeSteps(y80, t80a); writeSteps(y80, new Transform(t80a.doc).addMark(3, 5, link));
  writeSteps(y81, t81a); writeSteps(y81, new Transform(t81a.doc).addMark(6, 7, link).addMark(8, 9, link));
  const entry = [...spansOf(y81).values()][0];
  expect([spansOf(y77).size, spansOf(y80).size, runCountOf(entry)]).toStrictEqual([2, 2, 4]);
});

test("[PROSE-26] sayRedone takenFrom reuses sole copy, consumes distinct copies, avoids self copies, and separates client clocks", () => {
  const [s1, s2, s3, s4] = [setupRedone(), setupRedone(), setupRedone(), setupRedone()];
  s1.yjs.transact(() => { s1.text.insert(3, "a"); againOf(s1.yjs).set(keyOf(posId(s1.text, 3)), `1.${keyOf(s1.r)}`); });
  const c1 = posId(s1.text, 3);
  sayRedone(s1.text, { undone: { deletions: s1.del, insertions: Y.createDeleteSet() }, rest: [{ deletions: Y.createDeleteSet(), insertions: dsOf([c1]) }], most: MAX_UPDATE_BYTES });
  expect([againOf(s1.yjs).get(keyOf(s1.now1)), againOf(s1.yjs).get(keyOf(s1.now2))]).toStrictEqual([`1.${keyOf(c1)}`, `1.${keyOf(c1)}`]);
  s2.yjs.transact(() => { s2.text.insert(3, "aa"); });
  const [u, rep] = [posId(s2.text, 3), posId(s2.text, 4)];
  s2.yjs.transact(() => { againOf(s2.yjs).set(keyOf(u), `1.${keyOf(s2.r)}`); againOf(s2.yjs).set(keyOf(rep), `1.${keyOf(s2.r)}`); againOf(s2.yjs).set(`${String(s2.yjs.clientID + 5)}.0`, `1.${keyOf(rep)}`); });
  sayRedone(s2.text, { undone: { deletions: s2.del, insertions: Y.createDeleteSet() }, rest: [{ deletions: Y.createDeleteSet(), insertions: dsOf([u, rep]) }], most: MAX_UPDATE_BYTES });
  sayRedone(s3.text, { undone: { deletions: s3.del, insertions: Y.createDeleteSet() }, rest: [{ deletions: Y.createDeleteSet(), insertions: dsOf([s3.now1, s3.now2]) }], most: MAX_UPDATE_BYTES });
  expect([againOf(s2.yjs).get(keyOf(s2.now1)), againOf(s3.yjs).get(keyOf(s3.now1))]).toStrictEqual([`2.${keyOf(u)}`, `2.${keyOf(s3.d1)}`]);
  const o4 = new Y.Doc({ gc: false });
  o4.clientID = s4.yjs.clientID + 1;
  o4.transact(() => { o4.getText(TEXT).insert(0, "a".repeat(s4.now1.clock + 1)); });
  Y.applyUpdate(s4.yjs, Y.encodeStateAsUpdate(o4));
  const oCopy = Y.createID(o4.clientID, s4.now1.clock);
  s4.yjs.transact(() => { againOf(s4.yjs).set(keyOf(oCopy), `1.${keyOf(s4.r)}`); });
  sayRedone(s4.text, { undone: { deletions: s4.del, insertions: Y.createDeleteSet() }, rest: [{ deletions: Y.createDeleteSet(), insertions: dsOf([s4.now1, s4.now2, oCopy]) }], most: MAX_UPDATE_BYTES });
  expect([againOf(s4.yjs).get(keyOf(s4.now1)), againOf(s4.yjs).get(keyOf(s4.now2))]).toStrictEqual([`1.${keyOf(oCopy)}`, `1.${keyOf(s4.d2)}`]);
});
