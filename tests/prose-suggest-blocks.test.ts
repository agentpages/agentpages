import { coversIn, proposed, schema, settled } from "@agentpages/prose";
import type { Node } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import { expect, test } from "vitest";
import { CELL, decidedOn, editedBy, GRID, proposals, shown } from "./support/proposals.ts";
import { docFrom, withIds } from "./support/prose.ts";
import { seeded } from "./support/random.ts";
import type { Edit } from "./support/suggested.ts";

const ANN = { s: "aaaaa", id: "v-ann", name: "Ann" };

const BEN = { s: "bbbbb", id: "v-ben", name: "Ben" };

test("[PROSE-36] the blocks of the cells that a merge takes in are proposed to move, each after the one before it", () => {
  const doc = withIds(docFrom(GRID), seeded(9));

  expect(proposals(editedBy(doc, { ops: [{ op: "set", target: { ...CELL, col: 1 }, colspan: 3 }], suggest: true }))).toStrictEqual([
    "cell c set",
    "cell d del",
    "textblock d move after c",
    "cell f del",
    "textblock f move after d",
  ]);
});

const placeOf = (doc: Node, words: string): { pos: number; node: Node } => {
  let found = { pos: -1, node: doc };
  doc.descendants((node, pos) => {
    if (node.isTextblock && node.textContent === words) found = { pos, node };
  });
  return found;
};

const removed = (edit: Transform, words: string): Transform => {
  const { pos, node } = placeOf(edit.doc, words);
  return edit.delete(pos, pos + node.nodeSize);
};

/** Takes a block out of its place and puts it before or after another, or at the end of the document. */
const putBeside = (edit: Transform, { words, beside, side }: { words: string; beside?: string; side: "before" | "after" }): Transform => {
  const { node } = placeOf(edit.doc, words);
  removed(edit, words);
  const there = beside === undefined ? { pos: edit.doc.content.size, node: schema.nodes.textblock.create() } : placeOf(edit.doc, beside);
  return edit.insert(side === "before" ? there.pos : there.pos + there.node.nodeSize - (beside === undefined ? 2 : 0), node);
};

/** A table whose cells hold more than one block. */
const blocksInCells = (): Node =>
  editedBy(withIds(docFrom(GRID), seeded(9)), {
    ops: [
      { op: "replace", target: CELL, content: { markdown: "d\n\ndd" }, force: true },
      { op: "replace", target: { ...CELL, col: 3 }, content: { markdown: "f\n\nff\n\nfff" }, force: true },
    ],
    suggest: false,
  });

test.each<[string, Edit, string[]]>([
  ["after a block of another cell", (edit) => putBeside(edit, { words: "f", beside: "d", side: "after" }), ["textblock f move after d"]],
  ["to begin a cell whose first block goes", (edit) => putBeside(removed(edit, "d"), { words: "f", beside: "dd", side: "before" }), ["textblock d del", "textblock f move after d"]],
  [
    "after another that moves there",
    (edit) => putBeside(putBeside(removed(edit, "d"), { words: "f", beside: "dd", side: "before" }), { words: "ff", beside: "f", side: "after" }),
    ["textblock d del", "textblock f move after d", "textblock ff move after f"],
  ],
  ["out of the table", (edit) => putBeside(edit, { words: "f", side: "after" }), ["textblock f move after table"]],
  ["to begin a cell whose blocks stay", (edit) => putBeside(edit, { words: "f", beside: "d", side: "before" }), ["textblock f ins", "textblock f del"]],
  [
    "after another that begins that cell",
    (edit) => putBeside(putBeside(edit, { words: "f", beside: "d", side: "before" }), { words: "ff", beside: "f", side: "after" }),
    ["textblock f ins", "textblock ff ins", "textblock f del", "textblock ff del"],
  ],
])("[PROSE-36] [PROSE-38] a block that someone moves %s is proposed to move after a block that stays or goes, else to go and come, and is moved when accepted and not when rejected", (...[, act, expected]) => {
  const doc = blocksInCells();
  const asked = act(new Transform(doc));
  const suggestion = proposed(asked, ANN).edit.doc;

  expect(proposals(suggestion)).toStrictEqual(expected);
  expect(shown(decidedOn(suggestion, true))).toBe(shown(asked.doc));
  expect(decidedOn(suggestion, false).toJSON()).toStrictEqual(doc.toJSON());
});

const styledLetters = (doc: Node): string[] => doc.child(0).children.map((letters) => `${letters.textContent}: ${letters.marks.map(({ type }) => type.name).join(" ")}`);

test("[PROSE-36] a person who suggests styles words at once, and not the letters beside them that they propose to remove", () => {
  const doc = docFrom("ab*x cd*");
  const asked = new Transform(doc).delete(3, 4);
  asked.addMark(1, 3, schema.mark("bold")).removeMark(3, 6, schema.marks.italic);
  const { edit } = proposed(asked, ANN);

  expect(styledLetters(edit.doc)).toStrictEqual(["ab: bold", "x: del italic", " cd: "]);
});

const blocksOf = (doc: Node): string[] => doc.children.map((node) => `${String(node.attrs.id)} ${node.textContent} ${coversIn(node).map(({ kind }) => kind).join(" ")}`.trim());

const splitAt = (doc: Node, at: number): Transform =>
  new Transform(doc).split(at, 1, [{ type: schema.nodes.textblock, attrs: { ...doc.resolve(at).parent.attrs, id: "new01" } }]);

const EMPTY_LAST = schema.node("doc", null, [docFrom("x").child(0), schema.nodes.textblock.create({ id: "a1" })]);

test.each<[string, Node, number, string[]]>([
  ["at the start of its words", docFrom("abc"), 1, ["new01  ins", "a0 abc"]],
  ["in its words", docFrom("abc"), 2, ["a0 a ins", "new01 bc"]],
  ["at the end of its words", docFrom("abc"), 4, ["a0 abc ins", "new01"]],
  ["that has no words", EMPTY_LAST, 4, ["a0 x", "a1  ins", "new01"]],
])("[PROSE-36] a block that someone splits %s stays where its words are, and what comes is the end of a block", (...[, doc, at, expected]) => {
  expect(blocksOf(proposed(splitAt(doc, at), ANN).edit.doc)).toStrictEqual(expected);
});

const suggestedAs = (doc: Node, [by, change]: [typeof ANN, (edit: Transform) => Transform]): Node => proposed(change(new Transform(doc)), by).edit.doc;

const proposedOfFirst = (doc: Node): string[] => coversIn(doc.child(0)).map(({ kind, fields }) => `${kind} ${String(fields.by)} ${JSON.stringify(fields.to ?? null)}`);

test("[PROSE-36] what an author proposes a block becomes adds to what they proposed of it before, beside what others propose of it", () => {
  const byAnn = suggestedAs(docFrom("Title"), [ANN, (edit) => edit.setNodeAttribute(0, "kind", "heading")]);
  const byBen = suggestedAs(byAnn, [BEN, (edit) => edit.setNodeAttribute(0, "align", "center")]);
  const again = suggestedAs(byBen, [ANN, (edit) => edit.setNodeAttribute(0, "level", 2)]);

  expect(proposedOfFirst(again)).toStrictEqual(['set v-ben {"align":"center"}', 'set v-ann {"kind":"heading","level":2}']);
});

test("[PROSE-36] a block that its author proposes whole becomes what they set it to at once, and what others set it to is proposed", () => {
  const doc = suggestedAs(docFrom("Title"), [ANN, (edit) => edit.insert(0, schema.nodes.textblock.create({ id: "new01" }, schema.text("New")))]);
  const set = [ANN, BEN].map((by) => suggestedAs(doc, [by, (edit) => edit.setNodeAttribute(0, "kind", "heading")]));

  expect(set.map((each) => [String(each.child(0).attrs.kind), proposedOfFirst(each)])).toStrictEqual([
    ["heading", ["ins v-ann null"]],
    ["paragraph", ["ins v-ann null", 'set v-ben {"kind":"heading"}']],
  ]);
});

const COMMENT = { kind: "comment", fields: { thread: "t1" } };

const endedBy = (kind: "ins" | "del"): { kind: string; fields: Record<string, unknown> } => ({ kind, fields: { s: kind === "ins" ? "aaaaa" : "bbbbb", by: "v-ann", name: null } });

test.each<["ins" | "del", "ins" | "del"]>([
  ["del", "ins"],
  ["ins", "del"],
])("[PROSE-36] a block whose end proposes %s, joined to one whose end proposes %s, ends as the second did and keeps its thread", (first, second) => {
  const blocks = docFrom("aa\n\nbb").children;
  const spans = [[COMMENT, endedBy(first)], [endedBy(second), COMMENT]];
  const edit = new Transform(schema.node("doc", null, blocks.map((node, at) => node.type.create({ ...node.attrs, spans: spans[at] }, node.content)))).delete(3, 5);
  settled(edit);

  expect(edit.doc.child(0).attrs.spans).toStrictEqual([COMMENT, endedBy(second)]);
});
