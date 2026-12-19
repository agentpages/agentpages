import type { Node } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import { againOf, ATOM_LETTER, blocksIn, groupsIn, insertBlocks, isTyping, parseMarkdown, sayRedone, schema, stepsWritten, TEXT, tooLargeOf, typeOfGroup } from "@agentpages/prose";
import { expect, test } from "vitest";
import * as Y from "yjs";

const textBlock = (id: string, body: string): Node => schema.node("textblock", { id }, [schema.text(body)]);

const oneCellTable = (id: string, rows: readonly [rowId: string, cellId: string, body: string][]): Node =>
  schema.node(
    "table",
    { id },
    rows.map(([rowId, cellId, body]) => schema.node("row", { id: rowId }, [schema.node("cell", { column: "c1" }, [textBlock(cellId, body)])])),
  );

const yDocOf = (nodes: readonly Node[]): Y.Doc => {
  const y = new Y.Doc();
  insertBlocks(y.getText(TEXT), [0, nodes]);
  return y;
};

const clockKey = ({ client, clock }: Y.ID): string => `${String(client)}.${String(clock)}`;

const itemIdAt = (text: Y.Text, index: number): Y.ID => {
  const found = Y.createRelativePositionFromTypeIndex(text, index).item;
  if (found === null) throw new Error(`no item at ${String(index)}`);
  return found;
};

const stackEntry = (manager: Y.UndoManager, index: number): { deletions: Y.Transaction["deleteSet"]; insertions: Y.Transaction["deleteSet"] } => {
  const entry = manager.undoStack[index];
  if (entry === undefined) throw new Error(`no stack entry ${String(index)}`);
  return entry;
};

test("[PROSE-19] [LIVE-18] sayRedone links redone letters only to deleted insertion copies, never live ones", () => {
  const yGone = yDocOf([textBlock("p1", "a")]);
  const textGone = yGone.getText(TEXT);
  const c0 = itemIdAt(textGone, 0);
  const umGone = new Y.UndoManager(textGone, { captureTimeout: 0 });
  yGone.transact(() => {
    textGone.insert(1, "a");
    textGone.delete(0, 1);
  });
  const c1 = itemIdAt(textGone, 0);
  againOf(yGone).set(clockKey(c1), `1.${clockKey(c0)}`);
  const undoneGone = stackEntry(umGone, 0);
  umGone.undo();
  const c2 = itemIdAt(textGone, 0);
  sayRedone(textGone, { undone: undoneGone, rest: [], most: 1000 });
  expect(againOf(yGone).get(clockKey(c2))).toBe(`1.${clockKey(c1)}`);

  const yLive = yDocOf([textBlock("p1", "a")]);
  const textLive = yLive.getText(TEXT);
  const l0 = itemIdAt(textLive, 0);
  const umLive = new Y.UndoManager(textLive, { captureTimeout: 0 });
  yLive.transact(() => { textLive.delete(0, 1); });
  const delL0 = stackEntry(umLive, 0);
  umLive.undo();
  const l2 = itemIdAt(textLive, 0);
  yLive.transact(() => { textLive.insert(1, "a"); });
  const l1 = itemIdAt(textLive, 1);
  againOf(yLive).set(clockKey(l1), `1.${clockKey(l0)}`);
  const insL1 = stackEntry(umLive, 0);
  sayRedone(textLive, { undone: { deletions: delL0.deletions, insertions: insL1.insertions }, rest: [], most: 1000 });
  expect(againOf(yLive).get(clockKey(l2))).toBe(`1.${clockKey(l0)}`);
});

test("[LIVE-18] [PROSE-46] moving a table budgets rename bytes so name restoration runs in its own transaction when little room remains", () => {
  const tbl = oneCellTable("tmove", [["r1", "pc", "x"]]);
  const para = textBlock("p2", "b".repeat(80));
  const doc = schema.node("doc", null, [tbl, para]);
  const yjs = yDocOf(doc.children);
  const idsPerUpdate: unknown[][] = [];
  yjs.on("update", () => {
    idsPerUpdate.push(blocksIn(yjs.getText(TEXT)).filter((n) => n.type.name === "table").map((n): unknown => n.attrs.id));
  });
  const tr = new Transform(doc).delete(0, tbl.nodeSize).insert(para.nodeSize, tbl);
  stepsWritten(yjs.getText(TEXT), [[tr], { most: 1350 }]);
  expect(idsPerUpdate.at(-2)).toHaveLength(1);
  expect(idsPerUpdate.at(-2)).not.toStrictEqual(["tmove"]);
  expect(idsPerUpdate.at(-1)).toStrictEqual(["tmove"]);
});

test("[DOC-26] [PROSE-19] typeOfGroup distinguishes multi-run tables, textblocks, empty groups, and orphan table markers", () => {
  const doc = schema.node("doc", null, [oneCellTable("t1", [["r1", "pc", "a"]]), textBlock("p1", "hi")]);
  const yjs = yDocOf(doc.children);
  const text = yjs.getText(TEXT);
  yjs.transact(() => {
    text.insertEmbed(text.length, new Y.Map([["type", "table"], ["id", "orphan"]]));
  });
  const groups = groupsIn(text);
  expect(typeOfGroup([])).toBe("textblock");
  expect(groups.map(typeOfGroup)).toStrictEqual(["table", "textblock", "end"]);
});

test("[PROSE-19] [LIVE-18] single-change budget checks exact inclusive limit and entry overhead, and isTyping requires every step in one block", () => {
  const doc = schema.node("doc", null, [textBlock("p1", "hello")]);
  const tr1 = new Transform(doc).insert(1, schema.text("a"));
  const tr2 = new Transform(tr1.doc).delete(1, 2);

  const yAtLimit = yDocOf(doc.children);
  const beforeAt = Y.getState(yAtLimit.store, yAtLimit.clientID);
  stepsWritten(yAtLimit.getText(TEXT), [[tr1, tr2], { most: 1064 }]);
  expect(Y.getState(yAtLimit.store, yAtLimit.clientID)).toBeGreaterThan(beforeAt);

  const yBelowLimit = yDocOf(doc.children);
  const beforeBelow = Y.getState(yBelowLimit.store, yBelowLimit.clientID);
  stepsWritten(yBelowLimit.getText(TEXT), [[tr1, tr2], { most: 1063 }]);
  expect(Y.getState(yBelowLimit.store, yBelowLimit.clientID)).toBe(beforeBelow);

  const mixed = new Transform(doc).insert(1, schema.text("z")).insert(doc.content.size + 1, textBlock("p2", "new"));
  expect(isTyping(mixed)).toBe(false);
});

test("[LIVE-18] [PROSE-46] mixed paragraph and table edits write the table by final outcome and tooLargeOf uses strict greater-than limit", () => {
  const baseTable = oneCellTable("t1", [["r1", "pc1", "a"]]);
  const doc = schema.node("doc", null, [textBlock("p1", "a"), baseTable]);
  const trPara = new Transform(doc).insert(2, schema.text("b"));
  const hugeTable = oneCellTable("t1", [["r1", "pc1", "a"], ["r2", "pc2", "x".repeat(1500)]]);
  const smallTable = oneCellTable("t1", [["r1", "pc1", "a"], ["r2", "pc2", "x"]]);
  const tblFrom = trPara.doc.child(0).nodeSize;
  const trHuge = new Transform(trPara.doc).replaceWith(tblFrom, trPara.doc.content.size, hugeTable);
  const trSmall = new Transform(trHuge.doc).replaceWith(tblFrom, trHuge.doc.content.size, smallTable);

  const yCheck = yDocOf(doc.children);
  expect(tooLargeOf(yCheck.getText(TEXT), [[trPara, trHuge, trSmall], 1000])).toBeUndefined();

  const seen: string[] = [];
  yCheck.on("update", () => {
    seen.push(blocksIn(yCheck.getText(TEXT)).map((n) => n.textContent).join("|"));
  });
  stepsWritten(yCheck.getText(TEXT), [[trPara, trHuge, trSmall], { most: 1000 }]);
  expect(seen.every((snap) => !snap.includes("x".repeat(100)))).toBe(true);

  const yExact = yDocOf([baseTable]);
  const dTable = schema.node("doc", null, [baseTable]);
  const trRow = new Transform(dTable).replaceWith(0, dTable.content.size, smallTable);
  expect(tooLargeOf(yExact.getText(TEXT), [[trRow], 735])).toBeUndefined();
  expect(tooLargeOf(yExact.getText(TEXT), [[trRow], 734])).toBe("row");
});

test("[DOC-15] [PROSE-19] oneLine strips atom placeholder letters from parsed code block languages", () => {
  const parsed = parseMarkdown(`\`\`\`js${ATOM_LETTER}\ncode\n\`\`\``);
  expect(parsed.blocks[0]?.attrs.language).toBe("js");
});
