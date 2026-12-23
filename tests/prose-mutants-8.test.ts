import { againOf, blocksIn, insertBlocks, parseMarkdown, printMarkdown, proseModel, sayRedone, schema, spansOf, stepsWritten, TEXT } from "@agentpages/prose";
import { Fragment, type Node, Slice } from "prosemirror-model";
import { ReplaceAroundStep, Transform } from "prosemirror-transform";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { blocksOf, doneBy, editedIn, idAt, idsOf, keyOf, letterIds, markerOf, mergedInto, readText, writtenAs } from "./support/prose-live.ts";

const block = (id: string, body: string): Node => schema.node("textblock", { id }, [schema.text(body)]);

const cellOf = (body: string): Node => schema.node("cell", null, [schema.node("textblock", null, [schema.text(body)])]);

const yDocOf = (nodes: readonly Node[]): Y.Doc => { const d = new Y.Doc(); insertBlocks(d.getText(TEXT), [0, nodes]); return d; };

const firstUndo = (manager: Y.UndoManager): { deletions: Y.Transaction["deleteSet"]; insertions: Y.Transaction["deleteSet"] } => {
  const entry = manager.undoStack[0];
  if (entry === undefined) throw new Error("empty undo stack");
  return entry;
};

test("[PROSE-19] [LIVE-18] sayRedone budgets map entry value bytes when splitting updates", () => {
  const yjs = yDocOf([block("p1", "abc")]);
  const text = yjs.getText(TEXT);
  const [a0, c0] = [idAt(text, 0), idAt(text, 2)];
  const manager = new Y.UndoManager(text, { captureTimeout: 0 });
  yjs.transact(() => {
    text.insert(1, "a");
    text.delete(0, 1);
    text.insert(1, "z");
    text.insert(4, "c");
    text.delete(3, 1);
  });
  againOf(yjs).set(keyOf(idAt(text, 0)), `1.${keyOf(a0)}`);
  againOf(yjs).set(keyOf(idAt(text, 3)), `1.${keyOf(c0)}`);
  const undone = firstUndo(manager);
  manager.undo();
  let updates = 0;
  yjs.on("update", () => { updates += 1; });
  sayRedone(text, { undone, rest: [], most: 200 });
  expect(updates).toBe(2);
});

test("[DOC-28] [DOC-32] [DOC-3] markdown tables handle spaced self-closing breaks and ragged rows, and inline tags anchor at tag start", () => {
  const [table] = parseMarkdown("| h |\n|---|\n| one<br />two |").blocks;
  expect(table?.child(1).child(0).textContent).toBe("one\ntwo");
  const ragged = schema.node("table", { header: true }, [
    schema.node("row", null, [cellOf("a"), cellOf("b")]),
    schema.node("row", null, [cellOf("c")]),
  ]);
  expect(printMarkdown([ragged])).toBe("| a | b |\n|---|---|\n| c |  |");
  const [para] = parseMarkdown("<!-- <u> -->hello<!-- </u> -->").blocks;
  expect(para?.textContent).toBe("<!-- <u> -->hello<!-- </u> -->");
  expect(para?.firstChild?.marks).toStrictEqual([]);
});

test("[DOC-28] [DOC-33] adding a small row before an existing oversized first row succeeds", () => {
  const doc = writtenAs(`| ${"x".repeat(1200)} |\n|---|\n| small |`);
  const [tableId = ""] = idsOf(doc);
  const verdict = proseModel.edit(doc, {
    edit: { ops: [{ op: "insert", at: { blocks: [tableId], row: 1 }, side: "before", content: { text: "tiny" } }], names: { me: "", people: [], enums: [], tabs: [] } },
    by: { id: "agent" },
    maxUpdateBytes: 1500,
  });
  expect(verdict.ok).toBe(true);
});

test("[PROSE-19] [LIVE-18] multi-range ReplaceAroundStep preserves exact stayed letter and marker identities", () => {
  const doc = schema.node("doc", null, [block("p1", "xabcyy")]);
  const yjs = yDocOf(doc.children);
  const text = yjs.getText(TEXT);
  const [secondY, marker] = [keyOf(idAt(text, 5)), keyOf(idAt(text, 6))];
  const tr = new Transform(doc).step(new ReplaceAroundStep(1, 6, 2, 5, new Slice(Fragment.from(schema.text("XX")), 0, 0), 2));
  stepsWritten(text, [[tr], { most: Infinity }]);
  expect(blocksIn(text)[0]?.textContent).toBe("XXabcy");
  expect(keyOf(idAt(text, 5))).toBe(secondY);
  expect(keyOf(idAt(text, 6))).toBe(marker);
});

test("[DOC-56] [DOC-33] [PROSE-25] merging a table with trailing loose text and a loose row after a real row preserves all words", () => {
  const doc = writtenAs("| a |\n|---|\n| b |");
  const update = doneBy(doc, (text) => {
    const endAt = text.length - 1;
    text.insertEmbed(endAt, markerOf({ type: "row", id: "" }));
    text.insertEmbed(endAt + 1, markerOf({ type: "cell", column: "looseCol" }));
    text.insert(endAt + 2, "rescued");
    text.insertEmbed(endAt + 9, markerOf({ type: "textblock", id: "lr1" }));
    text.insert(text.length, "stray");
  });
  mergedInto(doc, update);
  const shown = readText(doc);
  expect(shown).toContain("rescued");
  expect(shown).toContain("stray");
});

test("[PROSE-19] [DOC-7] span root lookup misses cache when clock precedes cached lead start", () => {
  const yjs = new Y.Doc();
  const text = yjs.getText(TEXT);
  yjs.transact(() => {
    text.insert(0, "a");
    text.insert(0, "xxxx");
    text.insertEmbed(5, markerOf({ type: "textblock", id: "p1" }));
  });
  againOf(yjs).set(`${String(yjs.clientID)}.1`, "4.99.10");
  spansOf(yjs).set("s1", { kind: "link", href: "https://example.com", runs: ["99.9.1"] });
  const [para] = blocksIn(text);
  expect(para?.textContent).toBe("xxxxa");
  expect(para?.lastChild?.marks).toStrictEqual([]);
});

test("[DOC-29] [DOC-32] insert accepts toggle blocks inside a cell", () => {
  const doc = writtenAs("| a |\n|---|\n| b |");
  const [tableId = ""] = idsOf(doc);
  editedIn(doc, {
    op: "insert",
    at: { blocks: [tableId], row: 1, col: 1 },
    side: "end",
    content: { markdown: "<details><summary>Open</summary>\n\nInside\n\n</details>" },
  });
  const shown = readText(doc);
  expect(shown).toContain("Open");
  expect(shown).toContain("Inside");
});

test("[PROSE-33] [LIVE-18] in-block replace preserves unchanged middle word ids, and multi-op split edit applies each step against its own doc", () => {
  const doc = writtenAs("A keep B");
  const keepIds = letterIds(doc, 0).slice(2, 6);
  editedIn(doc, { op: "replace", target: { find: "A keep B" }, content: { text: "X keep Y" } });
  expect(letterIds(doc, 0).slice(2, 6)).toStrictEqual(keepIds);

  const doc2 = writtenAs("ab");
  editedIn(
    doc2,
    { op: "replace", target: { find: "ab" }, content: { markdown: "first\n\nsecond" } },
    { op: "insert", at: { root: true }, side: "end", content: { text: "extra" } },
  );
  expect(blocksOf(doc2)).toStrictEqual(["first", "second", "extra"]);
});

test("[PROSE-19] [LIVE-18] inserting, editing first letter, and deleting a block in one transform writes no self-referential again entry", () => {
  const doc = schema.node("doc", null, [block("p0", "keep")]);
  const yjs = yDocOf(doc.children);
  const tr = new Transform(doc).insert(0, block("p1", "hello")).replaceWith(1, 2, schema.text("j")).delete(0, 7);
  stepsWritten(yjs.getText(TEXT), [[tr], { most: Infinity }]);
  expect(againOf(yjs).size).toBe(0);
});
