import { coversIn, proposed, schema, settled } from "@agentpages/prose";
import type { Node } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import { expect, test } from "vitest";
import { CELL, decidedOn, editedBy, GRID, proposals, suggestionOf } from "./support/proposals.ts";
import { counting, docFrom, withIds } from "./support/prose.ts";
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

const lastRowGone = (edit: Transform): Transform => {
  const table = edit.doc.child(0);
  return edit.delete(table.nodeSize - 1 - table.child(table.childCount - 1).nodeSize, table.nodeSize - 1);
};

const rowGone = (edit: Transform, row: number): Transform => {
  const table = edit.doc.child(0);
  const start = 1 + table.children.slice(0, row).reduce((sum, { nodeSize }) => sum + nodeSize, 0);
  return edit.delete(start, start + table.child(row).nodeSize);
};

const typedIn = (edit: Transform, words: string): Transform => edit.insert(placeOf(edit.doc, words).pos + 2, schema.text("X"));

const writtenAfter = (edit: Transform, words: string): Transform => {
  const { pos, node } = placeOf(edit.doc, words);
  return edit.insert(pos + node.nodeSize, schema.nodes.textblock.create(null, schema.text("new")));
};

test.each<[string, Edit, string[]]>([
  ["to begin a cell whose first block goes, as a block of another cell goes", (edit) => putBeside(removed(removed(edit, "fff"), "d"), { words: "f", beside: "dd", side: "before" }), ["textblock d del", "textblock f move after d", "textblock fff del"]],
  ["as the last row goes", (edit) => lastRowGone(putBeside(edit, { words: "f", beside: "d", side: "after" })), ["textblock f move after d", "row ghi del", "cell g del", "textblock g del", "cell h del", "textblock h del", "cell i del", "textblock i del"]],
  ["to a cell that gets a new block", (edit) => writtenAfter(putBeside(edit, { words: "f", beside: "d", side: "after" }), "dd"), ["textblock new ins", "textblock f move after d"]],
  ["out of a row that goes", (edit) => rowGone(putBeside(edit, { words: "dd", side: "after" }), 1), ["row cdddffffff del", "cell c del", "textblock c del", "cell ddd del", "textblock d del", "textblock dd move after table", "cell ffffff del", "textblock f del", "textblock ff del", "textblock fff del"]],
  ["to another cell and is changed, as a block comes where it was", (edit) => typedIn(putBeside(writtenAfter(edit, "d"), { words: "dd", beside: "f", side: "after" }), "dd"), ["textblock dXd move after f", "textblock new ins"]],
  ["to another cell and is changed, as a block comes before the table", (edit) => typedIn(putBeside(edit, { words: "dd", beside: "f", side: "after" }), "dd").insert(0, schema.nodes.textblock.create(null, schema.text("new"))), ["textblock new ins", "textblock dXd move after f"]],
  ["after a block of another cell", (edit) => putBeside(edit, { words: "f", beside: "d", side: "after" }), ["textblock f move after d"]],
  ["to begin a cell whose first block goes", (edit) => putBeside(removed(edit, "d"), { words: "f", beside: "dd", side: "before" }), ["textblock d del", "textblock f move after d"]],
  [
    "after another that moves there",
    (edit) => putBeside(putBeside(removed(edit, "d"), { words: "f", beside: "dd", side: "before" }), { words: "ff", beside: "f", side: "after" }),
    ["textblock d del", "textblock f move after d", "textblock ff move after f"],
  ],
  ["out of the table, as the only block of its cell", (edit) => putBeside(edit, { words: "c", side: "after" }), ["textblock c move after table"]],
  [
    "out of a row that goes, as the only block of its cell",
    (edit) => rowGone(putBeside(edit, { words: "c", side: "after" }), 1),
    ["row cdddffffff del", "cell c del", "textblock c move after table", "cell ddd del", "textblock d del", "textblock dd del", "cell ffffff del", "textblock f del", "textblock ff del", "textblock fff del"],
  ],
  ["out of the table", (edit) => putBeside(edit, { words: "f", side: "after" }), ["textblock f move after table"]],
  ["to begin a cell whose blocks stay", (edit) => putBeside(edit, { words: "f", beside: "d", side: "before" }), ["textblock f ins", "textblock f del"]],
  [
    "after another that begins that cell",
    (edit) => putBeside(putBeside(edit, { words: "f", beside: "d", side: "before" }), { words: "ff", beside: "f", side: "after" }),
    ["textblock f ins", "textblock ff ins", "textblock f del", "textblock ff del"],
  ],
])("[PROSE-36] [PROSE-38] a block that someone moves %s is proposed to move after a block that stays or goes, else to go and come, and is moved when accepted and not when rejected", (...[, act, expected]) => {
  const { suggestion, decided, wanted } = suggestionOf(blocksInCells(), act);

  expect(proposals(suggestion)).toStrictEqual(expected);
  expect(decided).toStrictEqual(wanted);
});

const styledLetters = (doc: Node): string[] => doc.child(0).children.map((letters) => `${letters.textContent}: ${letters.marks.map(({ type }) => type.name).join(" ")}`);

test("[PROSE-36] a person who suggests styles words at once, and not the letters beside them that they propose to remove", () => {
  const doc = docFrom("ab*x cd*");
  const asked = new Transform(doc).delete(3, 4);
  asked.addMark(1, 3, schema.mark("bold")).removeMark(3, 6, schema.marks.italic);
  const { edit } = proposed(asked, { by: ANN, random: counting() });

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
  expect(blocksOf(proposed(splitAt(doc, at), { by: ANN, random: counting() }).edit.doc)).toStrictEqual(expected);
});

const suggestedAs = (doc: Node, [by, change]: [typeof ANN, (edit: Transform) => Transform]): Node => proposed(change(new Transform(doc)), { by, random: counting() }).edit.doc;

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

const lettersOf = (doc: Node): string[] => doc.child(0).children.map((letters) => `${letters.textContent}: ${coversIn(letters).map(({ kind, fields }) => `${kind} ${String(fields.s)}`).join(", ")}`);

test("[PROSE-36] [PROSE-38] what an author removes of what they proposed changes at once, and what others proposed stays, struck as theirs too", () => {
  const byBen = suggestedAs(docFrom("one two three"), [BEN, (edit) => edit.insert(14, schema.text(" four")).delete(5, 9)]);
  const byAnn = suggestedAs(byBen, [ANN, (edit) => edit.insert(19, schema.text("!")).delete(15, 17).delete(5, 9).delete(2, 3)]);
  const again = suggestedAs(byAnn, [{ ...ANN, s: "ccccc" }, (edit) => edit.delete(19, 20).delete(1, 4)]);

  expect(lettersOf(byAnn)).toStrictEqual(["o: ", "n: del aaaaa", "e : ", "two : del bbbbb, del aaaaa", "three: ", " : ins bbbbb", "fo: ins bbbbb, del aaaaa", "ur: ins bbbbb", "!: ins aaaaa"]);
  expect(lettersOf(again)).toStrictEqual(["o: del ccccc", "n: del aaaaa", "e: del ccccc", " : ", "two : del bbbbb, del aaaaa", "three: ", " : ins bbbbb", "fo: ins bbbbb, del aaaaa", "ur: ins bbbbb"]);
});

test.each<[string, Edit]>([
  ["takes away words around some it took away before, then writes after them", (edit) => edit.delete(2, 3).delete(1, 3).insert(3, schema.text("X"))],
  ["writes more before words it took away, then writes right after them", (edit) => edit.delete(4, 5).replaceWith(1, 2, schema.text("ZZ")).insert(5, schema.text("Y"))],
  ["writes right before words it took away", (edit) => edit.delete(4, 5).insert(4, schema.text("Y"))],
  ["takes away words that end where it took away others", (edit) => edit.delete(4, 5).delete(2, 4).insert(2, schema.text("W"))],
  ["takes away words that begin where it took away others", (edit) => edit.delete(2, 3).delete(2, 4).insert(2, schema.text("V"))],
  ["writes more before words it took away, then writes before them", (edit) => edit.delete(4, 5).replaceWith(1, 2, schema.text("ZZ")).insert(4, schema.text("Y"))],
  ["writes where it took away words, then after that", (edit) => edit.delete(2, 3).insert(2, schema.text("X")).insert(4, schema.text("Y"))],
  ["takes away words that end where it took away others, then writes after them", (edit) => edit.delete(4, 5).delete(2, 4).insert(3, schema.text("W"))],
  ["takes away words that begin where it took away others, then writes after them", (edit) => edit.delete(2, 3).delete(2, 4).insert(3, schema.text("V"))],
])("[PROSE-36] [PROSE-38] a suggestion of one who %s is all of it when accepted and none of it when rejected", (...[, act]) => {
  const doc = docFrom("abcdef");
  const asked = act(new Transform(doc));
  const suggestion = proposed(asked, { by: ANN, random: counting() }).edit.doc;

  expect([decidedOn(suggestion, true).textContent, decidedOn(suggestion, false).textContent]).toStrictEqual([asked.doc.textContent, doc.textContent]);
});

test("[PROSE-36] what someone writes where they took away words comes after those, and what takes the place of words comes before those that go after them", () => {
  const [inserted, replacing] = [(edit: Transform) => edit.delete(2, 3).insert(2, schema.text("X")), (edit: Transform) => edit.delete(4, 5).replaceWith(2, 4, schema.text("Y"))].map((act) => lettersOf(proposed(act(new Transform(docFrom("abcdef"))), { by: ANN, random: counting() }).edit.doc));

  expect([inserted, replacing]).toStrictEqual([
    ["a: ", "b: del aaaaa", "X: ins aaaaa", "cdef: "],
    ["a: ", "bc: del aaaaa", "Y: ins aaaaa", "d: del aaaaa", "ef: "],
  ]);
});


test("[PROSE-36] a block that its author proposes to remove, or that others wrote in, is no block they propose whole: what they set it to is proposed", () => {
  const struck = suggestedAs(docFrom("Title\n\nnext"), [ANN, (edit) => edit.delete(0, 7)]);
  const written = suggestedAs(docFrom("Title"), [ANN, (edit) => edit.insert(0, schema.nodes.textblock.create({ id: "new01" }, schema.text("New")))]);
  const typedInto = suggestedAs(written, [BEN, (edit) => edit.insert(4, schema.text("X"))]);
  const set = [struck, typedInto].map((doc) => suggestedAs(doc, [ANN, (edit) => edit.setNodeAttribute(0, "kind", "heading")]));

  expect(set.map((doc) => [String(doc.child(0).attrs.kind), proposedOfFirst(doc)])).toStrictEqual([
    ["paragraph", ["del v-ann null", 'set v-ann {"kind":"heading"}']],
    ["paragraph", ["ins v-ann null", 'set v-ann {"kind":"heading"}']],
  ]);
});

test("[PROSE-36] a block that its author proposed to set and then removes is proposed to go", () => {
  const set = suggestedAs(docFrom("Title\n\nnext"), [ANN, (edit) => edit.setNodeAttribute(0, "kind", "heading")]);
  const struck = suggestedAs(set, [ANN, (edit) => edit.delete(0, 7)]);

  expect([proposedOfFirst(struck), lettersOf(struck)]).toStrictEqual([['set v-ann {"kind":"heading"}', "del v-ann null"], ["Title: del aaaaa"]]);
});
