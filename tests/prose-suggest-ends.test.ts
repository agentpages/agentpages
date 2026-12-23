import { expect, test } from "vitest";
import { Transform } from "prosemirror-transform";
import { Fragment, type Node, Slice } from "prosemirror-model";
import { coversIn, isTyping, schema, settled } from "@agentpages/prose";

const BEN = [{ kind: "ins", fields: { s: "bbbbb", by: "v-ben", name: null } }];

const block = (id: string, text: string): Node => schema.node("textblock", { id, spans: BEN }, [schema.text(text)]);

const cell = (column: string, id: string): Node => schema.node("cell", { column }, [schema.node("textblock", { id }, [schema.text(id)])]);

test("[PROSE-36] a block that a step puts back whole, at the start of what it writes, keeps the suggestions on it", () => {
  const moved = block("a2", "five");
  const edit = new Transform(schema.node("doc", null, [block("a0", "one"), block("a1", "two"), moved])).delete(10, 16).insert(5, moved);
  settled(edit);

  expect(edit.doc.children.map((node) => [String(node.attrs.id), coversIn(node).length])).toStrictEqual([["a0", 1], ["a2", 1], ["a1", 1]]);
});

test("[PROSE-36] letters typed in a cell leave the suggestion on its table", () => {
  const table = schema.node("table", { id: "t0", spans: BEN }, [schema.node("row", { id: "r0" }, [cell("c0", "aa"), cell("c1", "bb")])]);
  const edit = new Transform(schema.node("doc", null, [table])).insert(5, schema.text("x"));
  settled(edit);

  expect([edit.doc.textContent, coversIn(edit.doc.child(0)).length]).toStrictEqual(["axabb", 1]);
});

const plain = (id: string, text: string): Node => schema.node("textblock", { id }, [schema.text(text)]);

test.each([
  ["a block split in two ends as it did: the suggestion on its end goes with the second", () => new Transform(schema.node("doc", null, [block("a0", "one two")])).split(4)],
  ["a block that one step puts in and a later one takes out leaves the suggestions on the block after it", () => new Transform(schema.node("doc", null, [plain("a0", "one"), block("a1", "two")])).insert(5, plain("x0", "new")).delete(5, 10)],
])("[PROSE-36] %s", (_, made) => {
  const edit = made();
  settled(edit);

  expect(edit.doc.children.map((node) => coversIn(node).length)).toStrictEqual([0, 1]);
});

test("[PROSE-36] a cell that a change puts in another place of its row keeps the suggestions on it", () => {
  const moving = schema.node("cell", { column: "c1", spans: BEN }, [schema.node("textblock", { id: "x0" }, [schema.text("xy")])]);
  const row = schema.node("row", { id: "r0" }, [cell("c0", "a0"), moving]);
  const edit = new Transform(schema.node("doc", null, [schema.node("table", { id: "t0" }, [row])]));
  edit.delete(row.nodeSize - moving.nodeSize, row.nodeSize).insert(2, moving);
  settled(edit);

  expect([edit.doc.textContent, coversIn(edit.doc.child(0).child(0).child(0)).length]).toStrictEqual(["xya0", 1]);
});

test("[PROSE-36] a row that a change moves to another table keeps the suggestions on it", () => {
  const moving = schema.node("row", { id: "r1", spans: BEN }, [cell("c0", "b0")]);
  const first = schema.node("table", { id: "t0" }, [schema.node("row", { id: "r0" }, [cell("c0", "a0")]), moving]);
  const edit = new Transform(schema.node("doc", null, [first, schema.node("table", { id: "t1" }, [schema.node("row", { id: "r2" }, [cell("c0", "c2")])])]));
  edit.insert(first.nodeSize + 1, moving).delete(1 + first.child(0).nodeSize, first.nodeSize - 1);
  settled(edit);

  expect([edit.doc.textContent, coversIn(edit.doc.child(1).child(0)).length]).toStrictEqual(["a0b0c2", 1]);
});

test("[LIVE-18] letters typed in a block that a thread is on are still typing, which is never too large to write", () => {
  const commented = schema.node("textblock", { id: "a0", spans: [{ kind: "comment", fields: { thread: "t1" } }] }, [schema.text("one")]);
  const edit = new Transform(schema.node("doc", null, [commented])).insert(2, schema.text("x"));
  settled(edit);

  expect([edit.doc.textContent, isTyping(edit)]).toStrictEqual(["oxne", true]);
});

test("[PROSE-36] what a change pastes at the end of a block takes the suggestions off its letters, though the block began before it", () => {
  const pasted = [schema.node("textblock", { id: "p0" }, [schema.text("xy", [schema.marks.ins.create(BEN[0]?.fields)])]), schema.node("textblock", { id: "p1" }, [schema.text("two")])];
  const doc = schema.node("doc", null, [schema.node("textblock", { id: "a0" }, [schema.text("one")]), schema.node("textblock", { id: "a1" }, [schema.text("three")])]);
  const edit = new Transform(doc).replace(4, 7, new Slice(Fragment.from([...pasted, schema.node("textblock", { id: "p2" }, [schema.text("zz")])]), 1, 1));
  settled(edit);

  expect(edit.doc.children.map((node) => [node.textContent, node.children.filter(({ marks }) => marks.length > 0).length])).toStrictEqual([["onexy", 0], ["two", 0], ["zzhree", 0]]);
});

const THREAD = schema.marks.comment.create({ thread: "t1" });

test("[PROSE-36] words with a thread typed right after the letters of a block that the same change put in keep their thread", () => {
  const edit = new Transform(schema.node("doc", null, [plain("a0", "one")])).insert(5, plain("x0", "ab")).insert(8, schema.text("cd", [THREAD]));
  settled(edit);

  expect(edit.doc.child(1).children.map((letters) => [letters.text, letters.marks.length])).toStrictEqual([["ab", 0], ["cd", 1]]);
});

test("[PROSE-36] a copy of a block, which has its id until the Store gives it another, comes as a new block with no suggestion of another on it", () => {
  const first = block("a0", "one");
  const edit = new Transform(schema.node("doc", null, [first, plain("a1", "two")])).insert(first.nodeSize, first);
  settled(edit);

  expect(edit.doc.children.map((node) => coversIn(node).length)).toStrictEqual([1, 0, 0]);
});

test("[PROSE-36] a block with no id comes as a new block, though the one that it takes the place of had none either", () => {
  const unnamed = schema.node("textblock", { id: null }, [schema.text("two")]);
  const edit = new Transform(schema.node("doc", null, [plain("a0", "one"), unnamed])).replaceWith(5, 5 + unnamed.nodeSize, schema.node("textblock", { id: null, spans: BEN }, [schema.text("new")]));
  settled(edit);

  expect(edit.doc.children.map((node) => [node.textContent, coversIn(node).length])).toStrictEqual([["one", 0], ["new", 0]]);
});

test("[PROSE-36] a block that a later step writes anew as another type, under its id, is not given the end of the block that an earlier step joined to it", () => {
  const edit = new Transform(schema.node("doc", null, [plain("a0", "one"), block("a1", "two")])).delete(3, 7);
  edit.replaceWith(0, edit.doc.child(0).nodeSize, schema.node("divider", { id: "a0" }));
  settled(edit);

  expect(edit.doc.children.map((node) => [node.type.name, coversIn(node).length])).toStrictEqual([["divider", 0]]);
});
