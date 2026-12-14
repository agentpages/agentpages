import type { Node } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import { againOf, blocksIn, insertBlocks, parseMarkdown, sayRedone, schema, stepsWritten, TEXT, tooLargeOf, weightOf } from "@agentpages/prose";
import { expect, test, vi } from "vitest";
import * as Y from "yjs";
import { doneBy, markerOf, mergedInto, readText, writtenAs } from "./support/prose-live.ts";

const para = (id: string, text: string): Node => schema.node("textblock", { id }, text === "" ? [] : [schema.text(text)]);

const cell = (attrs: Record<string, unknown>, child: Node): Node => schema.node("cell", attrs, [child]);

const row = (id: string, cells: readonly Node[]): Node => schema.node("row", { id }, cells);

const table = (id: string, rows: readonly Node[]): Node => schema.node("table", { id }, rows);

const docWith = (nodes: readonly Node[]): Y.Doc => {
  const yjs = new Y.Doc();
  yjs.transact(() => { insertBlocks(yjs.getText(TEXT), [0, nodes]); });
  return yjs;
};

const idAt = (text: Y.Text, pos: number): Y.ID => {
  const item = Y.createRelativePositionFromTypeIndex(text, pos).item;
  if (item === null) throw new Error(`missing at ${String(pos)}`);
  return item;
};

const undoItem = (um: Y.UndoManager, at: number): { deletions: Y.Transaction["deleteSet"]; insertions: Y.Transaction["deleteSet"] } => {
  const item = um.undoStack[at];
  if (item === undefined) throw new Error(`missing stack ${String(at)}`);
  return item;
};

const tableIds = (text: Y.Text): unknown[] =>
  blocksIn(text).filter((n) => n.type.name === "table").map((n): unknown => n.attrs.id);

const fakeRandom = (): (() => number) => {
  let calls = 0;
  return () => {
    calls += 1;
    return calls <= 5 ? 0 : 0.5;
  };
};

test("[DOC-26] [PROSE-19] single-save table replacement keeps distinct end keys and row id replacement creates a new row marker", () => {
  const t1 = table("t1", [row("r1", [cell({ column: "c1" }, para("p1", "a"))])]);
  const t2 = table("t2", [row("r2", [cell({ column: "c2" }, para("p2", "b"))])]);
  const dRep = schema.node("doc", null, [t1]);
  const yRep = docWith(dRep.children);
  stepsWritten(yRep.getText(TEXT), [[new Transform(dRep).replaceWith(0, dRep.content.size, t2)], { most: 10000 }]);
  expect(againOf(yRep).size).toBe(0);
  const tRow = table("t1", [row("r2", [cell({ column: "c1" }, para("p1", "a"))])]);
  const yRow = docWith(dRep.children);
  const beforeClock = idAt(yRow.getText(TEXT), 1).clock;
  stepsWritten(yRow.getText(TEXT), [[new Transform(dRep).replaceWith(0, dRep.content.size, tRow)], { most: 10000 }]);
  expect(idAt(yRow.getText(TEXT), 1).clock).not.toBe(beforeClock);
});

test("[PROSE-19] [LIVE-18] weightOf counts only newly written structs and sayRedone ignores un-redone deletions with standing copies", () => {
  const yWeight = docWith([para("p1", "hello world")]);
  const weights: number[] = [];
  yWeight.on("afterTransaction", (tr: Y.Transaction) => { weights.push(weightOf(tr)); });
  yWeight.transact(() => { yWeight.getText(TEXT).insert(0, "x"); });
  expect(weights[0]).toBeLessThan(80);
  const yRedo = docWith([para("p1", "a")]);
  const text = yRedo.getText(TEXT);
  const c0 = idAt(text, 0);
  const um = new Y.UndoManager(text, { captureTimeout: 0 });
  yRedo.transact(() => { text.insert(1, "a"); });
  const c1 = idAt(text, 1);
  againOf(yRedo).set(`${String(yRedo.clientID)}.${String(c1.clock)}`, `1.${String(c0.client)}.${String(c0.clock)}`);
  yRedo.transact(() => { text.delete(0, 1); });
  sayRedone(text, { undone: undoItem(um, 1), rest: [undoItem(um, 0)], most: 1000 });
  expect(againOf(yRedo).size).toBe(1);
});

test("[PROSE-19] [LIVE-18] movedParts handles duplicated staying keys and isMove detects moves paired with new blocks", () => {
  const dDup = schema.node("doc", null, [para("p1", "a".repeat(80)), para("p2", "b".repeat(80))]);
  const yDup = docWith(dDup.children);
  const trDup = new Transform(dDup).delete(dDup.child(0).nodeSize, dDup.content.size).insert(0, dDup.child(1));
  trDup.insert(trDup.doc.content.size, para("p1", "c".repeat(80)));
  stepsWritten(yDup.getText(TEXT), [[trDup], { most: 200 }]);
  expect(blocksIn(yDup.getText(TEXT)).map((n) => n.textContent)).toStrictEqual(["b".repeat(80), "a".repeat(80), "c".repeat(80)]);
  const yMix = docWith(dDup.children);
  const seen: string[] = [];
  yMix.on("update", () => { seen.push(blocksIn(yMix.getText(TEXT)).map((n) => n.textContent).join("|")); });
  const trMix = new Transform(dDup).delete(0, dDup.child(0).nodeSize).insert(dDup.child(1).nodeSize, [dDup.child(0), para("pNew", "n".repeat(80))]);
  stepsWritten(yMix.getText(TEXT), [[trMix], { most: 200 }]);
  expect(seen.every((s) => s.includes("a".repeat(80)))).toBe(true);
});

test("[LIVE-18] [PROSE-46] moving renames only moved tables with non-colliding temporary ids, budgets rename bytes, and skips non-table renames", () => {
  const [p1, p2] = [para("p1", "a".repeat(80)), para("p2", "b".repeat(80))];
  const tNew = table("tnew", [row("rn", [cell({ column: "cn" }, para("pn", "z".repeat(40)))])]);
  const dNew = schema.node("doc", null, [p1, p2]);
  const yNew = docWith(dNew.children);
  const newIds: unknown[][] = [];
  yNew.on("update", () => { newIds.push(tableIds(yNew.getText(TEXT))); });
  const trNew = new Transform(dNew).delete(0, p1.nodeSize).insert(p2.nodeSize, [p1, tNew]);
  stepsWritten(yNew.getText(TEXT), [[trNew], { most: 250 }]);
  expect(newIds.filter((list) => list.length > 0).every((list) => list.includes("tnew"))).toBe(true);
  const tA = table("aaaaa", [row("r1", [cell({ column: "c1" }, para("pc", "c".repeat(60)))])]);
  const dTbl = schema.node("doc", null, [tA, p2]);
  const yTbl = docWith(dTbl.children);
  const spy = vi.spyOn(Math, "random").mockImplementation(fakeRandom());
  const tableSnapshots: unknown[][] = [];
  yTbl.on("update", () => { tableSnapshots.push(tableIds(yTbl.getText(TEXT))); });
  const trTbl = new Transform(dTbl).delete(0, tA.nodeSize).insert(p2.nodeSize, tA);
  stepsWritten(yTbl.getText(TEXT), [[trTbl], { most: 1200 }]);
  spy.mockRestore();
  expect(tableSnapshots.filter((ts) => ts.length === 2).some((ts) => ts[0] !== ts[1])).toBe(true);
  expect(tableSnapshots.at(-2)).toHaveLength(1);
  expect(tableSnapshots.at(-2)).not.toStrictEqual(["aaaaa"]);
  expect(tableSnapshots.at(-1)).toStrictEqual(["aaaaa"]);
  const yPara = docWith(dNew.children);
  let txCount = 0;
  yPara.on("afterTransaction", () => { txCount += 1; });
  const trPara = new Transform(dNew).delete(0, p1.nodeSize).insert(p2.nodeSize, p1);
  stepsWritten(yPara.getText(TEXT), [[trPara], { most: 450 }]);
  expect(txCount).toBe(4);
});

test("[PROSE-19] [LIVE-18] changedBlocks preserves edited unmoved trailing blocks during swaps", () => {
  const d0 = schema.node("doc", null, [para("p0", "keep0"), para("p1", "x".repeat(80)), para("p2", "y".repeat(80)), para("p3", "a".repeat(80)), para("p4", "keep4")]);
  const y = docWith(d0.children);
  const tr = new Transform(d0).delete(d0.child(0).nodeSize, d0.child(0).nodeSize + d0.child(1).nodeSize);
  tr.insert(tr.doc.child(0).nodeSize + tr.doc.child(1).nodeSize, d0.child(1));
  const p3At = tr.doc.child(0).nodeSize + tr.doc.child(1).nodeSize + tr.doc.child(2).nodeSize;
  tr.replaceWith(p3At, p3At + d0.child(3).nodeSize, para("p3", "b".repeat(80)));
  stepsWritten(y.getText(TEXT), [[tr], { most: 200 }]);
  expect(blocksIn(y.getText(TEXT))[3]?.textContent).toBe("b".repeat(80));
});

test("[LIVE-18] [PROSE-46] column writes reject duplicate tables and colspan cells, avoid linking gapped rows, and count only cells as stages", () => {
  const t1 = table("t1", [row("r1", [cell({ column: "c1" }, para("p1", "a"))])]);
  const dDup = schema.node("doc", null, [t1]);
  const yDup = docWith(dDup.children);
  stepsWritten(yDup.getText(TEXT), [[new Transform(dDup).insert(dDup.content.size, t1)], { most: 100 }]);
  expect(blocksIn(yDup.getText(TEXT))).toHaveLength(2);
  const t2 = table("t1", [row("r1", [cell({ column: "c1" }, para("p1", "a"))]), row("r2", [cell({ column: "c1" }, para("p2", "b"))])]);
  const tSpan = table("t1", [
    row("r1", [cell({ column: "c1" }, para("p1", "a")), cell({ column: "c2", colspan: 2 }, para("p3", "x".repeat(80)))]),
    row("r2", [cell({ column: "c1" }, para("p2", "b")), cell({ column: "c2", colspan: 2 }, para("p4", "y".repeat(80)))]),
  ]);
  const d2 = schema.node("doc", null, [t2]);
  const ySpan = docWith(d2.children);
  expect(tooLargeOf(ySpan.getText(TEXT), [[new Transform(d2).replaceWith(0, d2.content.size, tSpan)], 900])).toBe("row");
  const tCol = table("t1", [
    row("r1", [cell({ column: "c1" }, para("p1", "a")), cell({ column: "c2" }, para("p3", "x".repeat(80)))]),
    row("r2", [cell({ column: "c1" }, para("p2", "b")), cell({ column: "c2" }, para("p4", "y".repeat(80)))]),
  ]);
  expect(tooLargeOf(ySpan.getText(TEXT), [[new Transform(d2).replaceWith(0, d2.content.size, tCol)], 900])).toBeUndefined();
  expect(tooLargeOf(ySpan.getText(TEXT), [[new Transform(d2).replaceWith(0, d2.content.size, tCol)], 850])).toBe("row");
  const tGap0 = table("t1", [
    row("r1", [cell({ column: "c1" }, para("p1", "a"))]),
    row("r2", [cell({ column: "c1" }, para("p2", "b")), cell({ column: "c2" }, para("p22", "m"))]),
    row("r3", [cell({ column: "c1" }, para("p3", "c"))]),
  ]);
  const tGap1 = table("t1", [
    row("r1", [cell({ column: "c1" }, para("p1", "a")), cell({ column: "c2" }, para("p12", "x".repeat(80)))]),
    row("r2", [cell({ column: "c1" }, para("p2", "b")), cell({ column: "c2" }, para("p22", "m"))]),
    row("r3", [cell({ column: "c1" }, para("p3", "c")), cell({ column: "c2" }, para("p32", "y".repeat(80)))]),
  ]);
  const dGap = schema.node("doc", null, [tGap0]);
  const yGap = docWith(dGap.children);
  const rowspans: unknown[] = [];
  yGap.on("update", () => { rowspans.push(blocksIn(yGap.getText(TEXT))[0]?.child(0).child(1).attrs.rowspan); });
  stepsWritten(yGap.getText(TEXT), [[new Transform(dGap).replaceWith(0, dGap.content.size, tGap1)], { most: 900 }]);
  expect(rowspans).toStrictEqual([1]);
});

test("[DOC-26] [DOC-15] square rescues trailing loose row text into previous row and toggles parse details with attributes", () => {
  const doc = writtenAs("| a | b |\n|---|---|\n| 1 | 2 |");
  const trailing = doneBy(doc, (text) => {
    const end = text.length - 1;
    text.insertEmbed(end, markerOf({ type: "row", id: "" }));
    text.insert(end + 1, "trailing");
    text.insertEmbed(end + 9, markerOf({ type: "textblock", id: "t9", kind: "paragraph" }));
  });
  mergedInto(doc, trailing);
  expect(readText(doc)).toContain("trailing");
  const parsed = parseMarkdown("<details open><summary>Title</summary>\n\nBody\n</details>");
  expect(parsed.blocks[0]?.attrs.kind).toBe("toggle");
  expect(parsed.blocks[0]?.textContent).toBe("Title");
  expect(parsed.blocks[1]?.textContent).toBe("Body");
});
