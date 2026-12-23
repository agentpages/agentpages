import type { LiveDocument } from "@agentpages/protocol";
import {
  againOf,
  blockOf,
  blocksIn,
  insertBlocks,
  printMarkdown,
  proseModel,
  runsIn,
  schema,
  spansOf,
  stepsWritten,
  TEXT,
  typeOfGroup,
  weightOf,
} from "@agentpages/prose";
import type { Node } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { docFrom, doneBy, idAt, keyOf, markerOf, mergedInto, readText, writtenAs } from "./support/prose-live.ts";

const para = (id: string | null, text: string): Node => schema.nodes.textblock.create({ id }, text === "" ? [] : [schema.text(text)]);

const table = (id: string, text: string): Node =>
  schema.nodes.table.create({ id }, [schema.nodes.row.create({ id: "r1" }, [schema.nodes.cell.create({ column: "c1" }, [para("c1p", text)])])]);

const seeded = (doc: Node): Y.Doc => {
  const yjs = new Y.Doc();
  yjs.transact(() => { insertBlocks(yjs.getText(TEXT), [0, doc.children]); });
  return yjs;
};

const itemIdsOf = (text: Y.Text): string[] => Array.from({ length: text.length }, (_, at) => keyOf(idAt(text, at)));

const mergeMessage = (document: LiveDocument, update: Uint8Array): string => {
  const res = proseModel.merge(document, { update, by: { id: "agent" } });
  return res.ok ? "" : res.refusal.message;
};

test("[PROSE-19] survived tracks multi-edit deletions, moves, type swaps, id reuse, and identical-copy moves", () => {
  const d0 = schema.node("doc", null, [para("a", "A".repeat(40)), para("x1", "X"), para("y", "Y"), para("x2", "X"), schema.nodes.divider.create({ id: "d" }), para("z", "Z".repeat(40))]);
  const tr1 = new Transform(d0);
  const x1End = d0.child(0).nodeSize + d0.child(1).nodeSize;
  tr1.delete(d0.child(0).nodeSize, x1End);
  const tr2 = new Transform(tr1.doc);
  const yPos = tr2.doc.child(0).nodeSize;
  tr2.replaceWith(yPos, yPos + tr2.doc.child(1).nodeSize, [para("x2", "X"), para("y", "Y")]);
  const divPos = tr2.doc.child(0).nodeSize + tr2.doc.child(1).nodeSize + tr2.doc.child(2).nodeSize + tr2.doc.child(3).nodeSize;
  const tr3 = new Transform(tr2.doc).delete(tr2.doc.child(0).nodeSize + tr2.doc.child(1).nodeSize + tr2.doc.child(2).nodeSize, divPos).replaceWith(divPos - tr2.doc.child(3).nodeSize, divPos - tr2.doc.child(3).nodeSize + 1, para("d", "nowText"));
  const yjs = seeded(d0);
  stepsWritten(yjs.getText(TEXT), [[tr1, tr2, tr3], { most: 120 }]);
  expect(schema.node("doc", null, blocksIn(yjs.getText(TEXT))).eq(tr3.doc)).toBe(true);
});

test("[PROSE-19] between slices only changed middle blocks at depth 0 and depth 1", () => {
  const d0 = schema.node("doc", null, [para("a", "alpha".repeat(15)), para("b", "beta".repeat(15)), para("c", "gamma".repeat(15))]);
  const bStart = d0.child(0).nodeSize;
  const trDepth1 = new Transform(d0).replaceWith(bStart + 1, bStart + 5, schema.text("BETA"));
  const y1 = seeded(d0);
  const before1 = itemIdsOf(y1.getText(TEXT));
  stepsWritten(y1.getText(TEXT), [[trDepth1], { most: 100 }]);
  expect(itemIdsOf(y1.getText(TEXT)).slice(0, 75)).toStrictEqual(before1.slice(0, 75));
  const trDepth0 = new Transform(d0).replaceWith(bStart, bStart + d0.child(1).nodeSize, para("b2", "replaced".repeat(10)));
  const y0 = seeded(d0);
  stepsWritten(y0.getText(TEXT), [[trDepth0], { most: 100 }]);
  expect(schema.node("doc", null, blocksIn(y0.getText(TEXT))).eq(trDepth0.doc)).toBe(true);
});

test("[PROSE-19] paired preserves matching suffix on moved block and skips table/end markers on chunked table moves", () => {
  const d0 = schema.node("doc", null, [para("a", "prefix suffix"), para("b", "pad".repeat(40)), table("t1", "cell".repeat(15))]);
  const tr = new Transform(d0).replaceWith(0, d0.content.size, [para("b", "pad".repeat(40)), para("a", "NEW suffix"), table("t1", "cell".repeat(15))]);
  const yjs = seeded(d0);
  stepsWritten(yjs.getText(TEXT), [[tr], { most: 150 }]);
  expect(schema.node("doc", null, blocksIn(yjs.getText(TEXT))).eq(tr.doc)).toBe(true);
  expect(againOf(yjs).size).toBeGreaterThan(0);
  const dT = schema.node("doc", null, [table("t1", "v".repeat(30)), para("p1", "w".repeat(50))]);
  const trT = new Transform(dT).replaceWith(0, dT.content.size, [para("p1", "w".repeat(50)), table("t1", "v".repeat(30))]);
  const yT = seeded(dT);
  stepsWritten(yT.getText(TEXT), [[trT], { most: 150 }]);
  expect(schema.node("doc", null, blocksIn(yT.getText(TEXT))).eq(trT.doc)).toBe(true);
});

test("[PROSE-19] editsWrites splits lead non-table edits before table edits and steps handles AttrStep", () => {
  const d0 = schema.node("doc", null, [schema.nodes.textblock.create({ id: "h1", kind: "heading", level: 1 }, [schema.text("title")]), table("t1", "x".repeat(40))]);
  const trLead = new Transform(d0).setNodeAttribute(0, "level", 2);
  const trTbl = new Transform(trLead.doc).replaceWith(trLead.doc.child(0).nodeSize, trLead.doc.content.size, table("t1", "y".repeat(40)));
  const yjs = seeded(d0);
  const beforeTitle = itemIdsOf(yjs.getText(TEXT)).slice(0, 5);
  stepsWritten(yjs.getText(TEXT), [[trLead, trTbl], { most: 120 }]);
  expect(itemIdsOf(yjs.getText(TEXT)).slice(0, 5)).toStrictEqual(beforeTitle);
  const dNull = schema.node("doc", null, [para(null, "loose")]);
  const yNull = seeded(dNull);
  const trMark = new Transform(dNull).setNodeAttribute(0, "id", "m1");
  stepsWritten(yNull.getText(TEXT), [[trMark], { most: 1000 }]);
  expect(blocksIn(yNull.getText(TEXT))[0]?.attrs.id).toBe("m1");
});

test("[PROSE-12] validates span entries, resolves overlapping spans by key order, separates clients, and merges unchanged span ops", () => {
  const doc = writtenAs("hello");
  const hId = idAt(docFrom(proseModel.state(doc)).getText(TEXT), 0);
  const run1 = `${String(hId.client)}.${String(hId.clock)}.1`;
  const run5 = `${String(hId.client)}.${String(hId.clock)}.5`;
  const bads: [unknown, string][] = [
    [123, "span 123"],
    [null, "span null"],
    [["x"], "span x"],
    [{ kind: "bold", runs: run1 }, "span bold"],
    [{ kind: "link", href: "https://a.test", extra: 1, runs: run1 }, "field extra on a link"],
    [{ kind: "link", href: "https://a.test", runs: "bad" }, "run bad"],
  ];
  for (const [entry, expected] of bads) {
    const upd = doneBy(doc, (_t, yjs) => { spansOf(yjs).set("k", entry); });
    expect(mergeMessage(doc, upd)).toContain(expected);
  }
  const updOverlap = doneBy(doc, (text, yjs) => {
    text.insert(0, "Z");
    spansOf(yjs).set("b", { kind: "link", href: "https://b.test", runs: run5 });
    spansOf(yjs).set("a", { kind: "link", href: "https://a.test", runs: run5 });
  });
  mergedInto(doc, updOverlap);
  const yjs = docFrom(proseModel.state(doc));
  expect(runsIn(yjs.getText(TEXT))[0]?.ops.length).toBe(2);
  expect(readText(doc)).toContain("https://b.test");
  expect(blocksIn(new Y.Text())).toStrictEqual([]);
});

test("[PROSE-12] schema validates highlight colors, footnote atom spec, and cell width bounds", () => {
  expect(() => { schema.text("x", [schema.mark("highlight", { color: "neon" })]).check(); }).toThrow(RangeError);
  expect(schema.nodes.footnote.spec.atom).toBe(true);
  expect(() => { schema.node("cell", { width: 40 }).check(); }).not.toThrow();
  expect(() => { schema.node("cell", { width: 1200 }).check(); }).not.toThrow();
  for (const bad of [39, 1201, 40.5, "40"]) {
    expect(() => { schema.node("cell", { width: bad }).check(); }).toThrow(RangeError);
  }
});

test("[PROSE-12] nested handles empty groups and text oneLine collapses newlines to spaces", () => {
  expect(typeOfGroup([])).toBe("textblock");
  expect(() => blockOf([])).toThrow("A block has no runs.");
  const heading = [schema.nodes.textblock.create({ id: "h1", kind: "heading", level: 1 }, [schema.text("hello\nworld")])];
  expect(printMarkdown(heading)).toBe("# hello world");
});

test("[LIVE-6] weightOf counts first-transaction single item and omits ENTRY for map key deletions", () => {
  const yjs = new Y.Doc();
  let firstWeight = 0;
  yjs.once("afterTransaction", (tx: Y.Transaction) => { firstWeight = weightOf(tx); });
  yjs.transact(() => { yjs.getText(TEXT).insert(0, "a"); });
  expect(firstWeight).toBeGreaterThan(0);
  yjs.transact(() => { yjs.getMap("look").set("font", "sans"); });
  expect(yjs.getMap("look").get("font")).toBe("sans");
  let textDel = 0;
  let mapDel = 0;
  yjs.once("afterTransaction", (tx: Y.Transaction) => { textDel = weightOf(tx); });
  yjs.transact(() => { yjs.getText(TEXT).delete(0, 1); });
  yjs.once("afterTransaction", (tx: Y.Transaction) => { mapDel = weightOf(tx); });
  yjs.transact(() => { yjs.getMap("look").delete("font"); });
  expect(textDel).toBeGreaterThan(mapDel);
});

test("[PROSE-19] copies onceEach triggers mended when a duplicate block marker is removed", () => {
  const doc = writtenAs("one");
  const y0 = docFrom(proseModel.state(doc));
  const [oId, mId] = [idAt(y0.getText(TEXT), 0), idAt(y0.getText(TEXT), 3)];
  const origId = String(runsIn(y0.getText(TEXT))[0]?.marker?.get("id"));
  const dup = doneBy(doc, (text, yjs) => {
    const start = text.length;
    const clock = Y.getState(yjs.store, yjs.clientID);
    text.insert(start, "one");
    const mClock = Y.getState(yjs.store, yjs.clientID);
    text.insertEmbed(start + 3, markerOf({ type: "textblock", id: origId, kind: "paragraph" }));
    againOf(yjs).set(`${String(yjs.clientID)}.${String(clock)}`, `3.${String(oId.client)}.${String(oId.clock)}`);
    againOf(yjs).set(`${String(yjs.clientID)}.${String(mClock)}`, `1.${String(mId.client)}.${String(mId.clock)}`);
  });
  mergedInto(doc, dup);
  expect(blocksIn(docFrom(proseModel.state(doc)).getText(TEXT))).toHaveLength(1);
});
