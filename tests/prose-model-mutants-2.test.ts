import {
  againOf,
  blocksIn,
  gridOf,
  insertBlocks,
  isBlankCell,
  isTyping,
  LOOSE,
  proseModel,
  runsIn,
  schema,
  slotAt,
  stepsWritten,
  TEXT,
  undoneNow,
} from "@agentpages/prose";
import { Fragment, Slice, type Node } from "prosemirror-model";
import { ReplaceAroundStep, ReplaceStep, Transform } from "prosemirror-transform";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { counting, docFrom as mdDoc, done, textOf, withIds } from "./support/prose.ts";
import { docFrom, doneBy, idAt, markerOf, mergedInto, writtenAs } from "./support/prose-live.ts";

const para = (id: string, text: string): Node => schema.nodes.textblock.create({ id }, text === "" ? [] : [schema.text(text)]);

const cell = (attrs: Record<string, unknown>, ...texts: Node[]): Node => schema.nodes.cell.create(attrs, texts);

const row = (id: string, ...cells: Node[]): Node => schema.nodes.row.create({ id }, cells);

const table = (id: string, ...rows: Node[]): Node => schema.nodes.table.create({ id }, rows);

const runSteps = (was: Node, [edits, most]: [readonly Transform[], number]): { yjs: Y.Doc; updates: Uint8Array[]; doc: Node } => {
  const yjs = new Y.Doc();
  yjs.transact(() => { insertBlocks(yjs.getText(TEXT), [0, was.children]); });
  const updates: Uint8Array[] = [];
  yjs.on("update", (u: Uint8Array) => { updates.push(u); });
  stepsWritten(yjs.getText(TEXT), [edits, { most }]);
  const doc = schema.node("doc", null, blocksIn(yjs.getText(TEXT)));
  return { yjs, updates, doc };
};

const itemIdsOf = (text: Y.Text): Y.ID[] => Array.from({ length: text.length }, (_, at) => idAt(text, at));

const centerCellIn = (text: Y.Text): Y.Map<unknown> | undefined =>
  runsIn(text).find((r) => r.marker?.get("type") === "cell" && r.marker.get("align") === "center")?.marker ?? undefined;

test("[DOC-26] slotAt checks all four bounds, gridOf clamps rowspan, and isBlankCell checks every child", () => {
  const t = table(
    "t1",
    row("r0", cell({ column: "c0" }, para("p0", "a")), cell({ column: "c1" }, para("p1", "b")), cell({ column: "c2" }, para("p2", "c"))),
    row("r1", cell({ column: "c0" }, para("p3", "d")), cell({ column: "c1", rowspan: 5, colspan: 2 }, para("p4", "m"))),
    row("r2", cell({ column: "c0" }, para("p5", "e"))),
  );
  const g = gridOf(t);
  expect(slotAt(g, { row: 1, col: 1 })?.rowspan).toBe(2);
  expect(slotAt(g, { row: 0, col: 1 })?.node.textContent).toBe("b");
  expect(slotAt(g, { row: 2, col: 2 })?.node.textContent).toBe("m");
  expect(slotAt(g, { row: 1, col: 0 })?.node.textContent).toBe("d");
  expect(slotAt(g, { row: 3, col: 1 })).toBeUndefined();
  expect(slotAt(g, { row: 1, col: 3 })).toBeUndefined();
  expect(isBlankCell(cell({}, para("b0", ""), para("b1", "hi")))).toBe(false);
  expect(isBlankCell(cell({}, para("b2", "")))).toBe(true);
});

test("[DOC-30] filled inherits column, align, and width from the first unmerged cell in each column", () => {
  const doc = writtenAs("| a | b | c |\n|---|:-:|--:|\n| 1 | 2 | 3 |");
  const ragged = doneBy(doc, (text) => {
    centerCellIn(text)?.set("width", 140);
    text.insertEmbed(text.length - 1, markerOf({ type: "row", id: "r9" }));
    text.insertEmbed(text.length - 1, markerOf({ type: "cell", column: "c0" }));
    text.insert(text.length - 1, "x");
    text.insertEmbed(text.length - 1, markerOf({ type: "textblock", id: "p9", kind: "paragraph" }));
  });
  mergedInto(doc, ragged);
  const parsed = blocksIn(docFrom(proseModel.state(doc)).getText(TEXT))[0];
  const lastRow = parsed?.child(parsed.childCount - 1);
  expect(lastRow?.child(1).attrs).toMatchObject({ align: "center", width: 140 });
  expect(lastRow?.child(2).attrs).toMatchObject({ align: "right" });
});

test("[DOC-26] repairs empty cells with zero textblocks into writable cells", () => {
  const doc = writtenAs("| a |\n|---|\n| 1 |");
  const emptyCell = doneBy(doc, (text) => {
    text.insertEmbed(text.length - 1, markerOf({ type: "row", id: "r5" }));
    text.insertEmbed(text.length - 1, markerOf({ type: "cell", column: "c5" }));
  });
  mergedInto(doc, emptyCell);
  const parsed = blocksIn(docFrom(proseModel.state(doc)).getText(TEXT))[0];
  expect(parsed?.child(2).child(0).childCount).toBe(1);
});

test("[DOC-28] splits column writes across two tables and handles non-cell edits alongside column edits", () => {
  const t1 = table("t1", row("r1", cell({ column: "c1" }, para("p1", "a"))), row("r2", cell({ column: "c1" }, para("p2", "b"))));
  const t2 = table("t2", row("r3", cell({ column: "c1" }, para("p3", "c"))), row("r4", cell({ column: "c1" }, para("p4", "d"))));
  const was = schema.node("doc", null, [t1, t2]);
  const t1New = table("t1", row("r1", cell({ column: "c1" }, para("p1", "a")), cell({ column: "c2" }, para("p5", "x".repeat(40)))), row("r2", cell({ column: "c1" }, para("p2", "b")), cell({ column: "c2" }, para("p6", "y".repeat(40)))));
  const t2New = table("t2", row("r3", cell({ column: "c1" }, para("p3", "c")), cell({ column: "c3" }, para("p7", "z".repeat(40)))), row("r4", cell({ column: "c1" }, para("p4", "d")), cell({ column: "c3" }, para("p8", "w".repeat(40)))));
  const now = schema.node("doc", null, [t1New, t2New]);
  const tr = new Transform(was).replaceWith(0, was.content.size, now.content);
  const res = runSteps(was, [[tr], 220]);
  expect(res.updates.length).toBeGreaterThan(1);
  expect(res.doc.eq(now)).toBe(true);
});

test("[DOC-28] falls back from columnWrites when existing cells change, merged cells arrive, or blocks are added at index 0", () => {
  const t = table("t1", row("r1", cell({ column: "c1" }, para("p1", "a"))), row("r2", cell({ column: "c1" }, para("p2", "b"))));
  const was = schema.node("doc", null, [t]);
  const cases = [
    schema.node("doc", null, [para("p0", "top"), table("t1", row("r1", cell({ column: "c1" }, para("p1", "a")), cell({ column: "c2" }, para("p3", "x"))), row("r2", cell({ column: "c1" }, para("p2", "b")), cell({ column: "c2" }, para("p4", "y"))))]),
    schema.node("doc", null, [table("t1", row("r1", cell({ column: "c1" }, para("p1", "changed")), cell({ column: "c2" }, para("p3", "x"))), row("r2", cell({ column: "c1" }, para("p2", "b")), cell({ column: "c2" }, para("p4", "y"))))]),
    schema.node("doc", null, [table("t1", row("r1", cell({ column: "c1" }, para("p1", "a")), cell({ column: "c2", rowspan: 2 }, para("p3", "x"))), row("r2", cell({ column: "c1" }, para("p2", "b"))))]),
  ];
  for (const now of cases) {
    const tr = new Transform(was).replaceWith(0, was.content.size, now.content);
    expect(runSteps(was, [[tr], 100]).doc.eq(now)).toBe(true);
  }
});

test("[DOC-27] handles row-only inserts, moving text out of deleted rows, and paragraphs around tables", () => {
  const t = table("t1", row("r1", cell({ column: "c1" }, para("p1", "a"))), row("r2", cell({ column: "c1" }, para("p2", "keep"))));
  const was = schema.node("doc", null, [t]);
  const movedOut = schema.node("doc", null, [table("t1", row("r1", cell({ column: "c1" }, para("p1", "a")))), para("p2", "keep")]);
  const trMove = new Transform(was).replaceWith(0, was.content.size, movedOut.content);
  expect(runSteps(was, [[trMove], 120]).doc.eq(movedOut)).toBe(true);
  const withAround = schema.node("doc", null, [para("top", "head".repeat(15)), table("t2", row("r9", cell({ column: "c9" }, para("p9", "cell".repeat(15))))), para("bot", "tail".repeat(15))]);
  const trInsert = new Transform(schema.node("doc")).replaceWith(0, 0, withAround.content);
  expect(runSteps(schema.node("doc"), [[trInsert], 260]).doc.eq(withAround)).toBe(true);
});

test("[PROSE-26] undoneNow keeps unmoved deletions when filtering out moved copies", () => {
  const yjs = new Y.Doc({ gc: false });
  const text = yjs.getText(TEXT);
  yjs.transact(() => { text.insert(0, "ab"); });
  const [aId, bId] = [idAt(text, 0), idAt(text, 1)];
  let del = Y.createDeleteSet();
  yjs.once("afterTransaction", (tx: Y.Transaction) => { del = tx.deleteSet; });
  yjs.transact(() => {
    text.delete(0, 2);
    text.insert(0, "a");
    againOf(yjs).set(`${String(aId.client)}.2`, `1.${String(aId.client)}.${String(aId.clock)}`);
  });
  const [res] = undoneNow(text, [[{ deletions: del, insertions: Y.createDeleteSet() }]]);
  const left = res?.deletions.clients.get(bId.client);
  expect(left).toStrictEqual([{ clock: bId.clock, len: 1 }]);
});

test("[PROSE-12] stores link spans in the Yjs spans root map", () => {
  const doc = writtenAs("[hi](https://a.test)");
  const yjs = docFrom(proseModel.state(doc));
  expect(yjs.getMap("spans").size).toBeGreaterThan(0);
});

test("[LIVE-6] cutToFit splits large deletions into bounded updates and leaves single-char deletes whole", () => {
  const long = "a".repeat(220);
  const was = schema.node("doc", null, [para("p1", long)]);
  const trMany = new Transform(was).delete(1, 221);
  const many = runSteps(was, [[trMany], 120]);
  expect(many.updates.length).toBeGreaterThan(2);
  expect(many.updates.length).toBeLessThan(10);
  expect(many.doc.child(0).textContent).toBe("");
  const trOne = new Transform(was).delete(1, 2);
  const one = runSteps(was, [[trOne], 120]);
  expect(one.updates.length).toBe(1);
  expect(one.doc.child(0).textContent).toBe("a".repeat(219));
});

test("[PROSE-19] stays preserves prefix letters, boundary tokens, and handles multi-range ReplaceAroundStep", () => {
  const was = schema.node("doc", null, [para("p1", "abcde")]);
  const yjs = new Y.Doc();
  yjs.transact(() => { insertBlocks(yjs.getText(TEXT), [0, was.children]); });
  const beforeIds = itemIdsOf(yjs.getText(TEXT)).map(({ clock }) => clock);
  const tr = new Transform(was).replaceWith(4, 5, schema.text("X"));
  stepsWritten(yjs.getText(TEXT), [[tr], { most: 1000 }]);
  const afterIds = itemIdsOf(yjs.getText(TEXT)).map(({ clock }) => clock);
  expect(afterIds.slice(0, 3)).toStrictEqual(beforeIds.slice(0, 3));
  const aroundDoc = schema.node("doc", null, [para("p1", "hello")]);
  const trAround = new Transform(aroundDoc).step(new ReplaceAroundStep(0, aroundDoc.content.size, 1, 6, new Slice(Fragment.from(para("p2", "")), 0, 0), 1, true));
  expect(runSteps(aroundDoc, [[trAround], 1000]).doc.child(0).textContent).toBe("hello");
});

test("[PROSE-5] endOfText places root-end inserts before trailing footnotes and after non-footnote blocks", () => {
  const onlyNotes = mdDoc("[^a]: note");
  expect(textOf(done(onlyNotes, { op: "insert", at: { root: true }, side: "end", content: { text: "body" } }).doc, { kind: "document" })).toMatch(/body[\s\S]*note/u);
  const mixed = schema.node("doc", null, [
    schema.nodes.textblock.create({ id: "f1", kind: "footnote" }, [schema.text("early")]),
    para("p1", "mid"),
    schema.nodes.textblock.create({ id: "f2", kind: "footnote" }, [schema.text("late")]),
    schema.nodes.textblock.create({ id: "p2", depth: 1 }, [schema.text("nested")]),
  ]);
  const inserted = done(mixed, { op: "insert", at: { root: true }, side: "end", content: { text: "after" } }).doc;
  expect(inserted.child(2).textContent).toBe("after");
  expect(inserted.child(3).attrs.kind).toBe("footnote");
});

test("[PROSE-12] isTyping, ReplaceStep openEnd, table/row id replacement, and repairIds handle edge cases", () => {
  const was = schema.node("doc", null, [para("p1", "hi"), para("p2", "yo")]);
  expect(isTyping(new Transform(was).insert(3, schema.text("!")))).toBe(true);
  expect(isTyping(new Transform(was).split(2))).toBe(false);
  expect(isTyping(new Transform(was).delete(2, 6))).toBe(false);
  const openEnd = new Transform(was).step(new ReplaceStep(0, 2, was.slice(0, 2)));
  expect(runSteps(was, [[openEnd], 1000]).doc.eq(was)).toBe(true);
  const looseDoc = schema.node("doc", null, [para(LOOSE, "x"), table("t1", row(LOOSE, cell({ column: "c1" }, para("p1", "a"))))]);
  const repaired = withIds(looseDoc, counting());
  expect(repaired.child(0).attrs.id).not.toBe(LOOSE);
  expect(repaired.child(1).child(0).attrs.id).toBe(LOOSE);
  const tWas = schema.node("doc", null, [table("t1", row("r1", cell({ column: "c1" }, para("p1", "a"))))]);
  const tNow = schema.node("doc", null, [table("t2", row("r2", cell({ column: "c1" }, para("p1", "a"))))]);
  const yTbl = new Y.Doc();
  yTbl.transact(() => { insertBlocks(yTbl.getText(TEXT), [0, tWas.children]); });
  const beforeTbl = itemIdsOf(yTbl.getText(TEXT)).map(({ clock }) => clock);
  stepsWritten(yTbl.getText(TEXT), [[new Transform(tWas).replaceWith(0, tWas.content.size, tNow.content)], { most: 1000 }]);
  const afterTbl = itemIdsOf(yTbl.getText(TEXT)).map(({ clock }) => clock);
  expect(afterTbl[0]).not.toBe(beforeTbl[0]);
  expect(afterTbl[1]).not.toBe(beforeTbl[1]);
  const openStart = new Transform(was).step(new ReplaceStep(2, was.content.size, was.slice(2, was.content.size)));
  expect(runSteps(was, [[openStart], 1000]).doc.eq(was)).toBe(true);
});
