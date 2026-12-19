import { coversIn, proposed, schema, settled, suggestionsIn } from "@agentpages/prose";
import type { DocOp } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import { expect, test } from "vitest";
import { counting, docFrom, withIds } from "./support/prose.ts";
import { placesIn } from "./support/places.ts";
import { CELL, decidedOn, editedBy, GRID, shown } from "./support/proposals.ts";
import { type Random, seeded } from "./support/random.ts";

const ANN = { s: "aaaaa", id: "v-ann", name: "Ann" };

const below = (random: Random, count: number): number => Math.floor(random() * count);

type Act = (edit: Transform, random: Random) => void;

const some = (edit: Transform, random: Random): number => {
  const places = placesIn(edit.doc);
  return places[below(random, places.length)] ?? 0;
};

const blockAt = ({ doc }: Transform, random: Random): { node: Node; pos: number } => {
  const index = below(random, doc.childCount);
  return { node: doc.child(index), pos: doc.children.slice(0, index).reduce((sum, { nodeSize }) => sum + nodeSize, 0) };
};

const type: Act = (edit, random) => {
  const pos = some(edit, random);
  edit.insert(pos, schema.text(`x${String(below(random, 100))}`));
};

const cut: Act = (edit, random) => {
  const { pos, node } = blockAt(edit, random);
  const places = placesIn(node).map((at) => pos + 1 + at).filter((at) => at < pos + node.nodeSize);
  const [one = 0, other = one] = [places[below(random, places.length)], places[below(random, places.length)]];
  if (node.isTextblock && one !== other) edit.delete(Math.min(one, other) - 1, Math.max(one, other) - 1);
};

/** A block that loses all its words and its end goes whole, so one letter of the first stays. */
const join: Act = (edit, random) => {
  const { pos, node } = blockAt(edit, random);
  const end = pos + node.nodeSize;
  if (node.content.size > 0 && edit.doc.nodeAt(end)?.isTextblock === true) edit.delete(end - 1 - below(random, node.content.size), end + 1 + below(random, (edit.doc.nodeAt(end)?.content.size ?? 0) + 1));
};

const split: Act = (edit, random) => {
  const pos = some(edit, random);
  if (edit.doc.resolve(pos).depth === 1) edit.split(pos, 1, [{ type: schema.nodes.textblock, attrs: { ...edit.doc.resolve(pos).parent.attrs, id: null } }]);
};

const remove: Act = (edit, random) => {
  const { pos, node } = blockAt(edit, random);
  if (edit.doc.childCount > 2) edit.delete(pos, pos + node.nodeSize);
};

const turn: Act = (edit, random) => {
  const { pos, node } = blockAt(edit, random);
  if (node.isTextblock) edit.setNodeMarkup(pos, null, { ...node.attrs, kind: "heading", level: 1 + below(random, 3) });
};

const add: Act = (edit, random) => {
  const { pos } = blockAt(edit, random);
  edit.insert(pos, random() < 0.5 ? schema.nodes.divider.create() : schema.nodes.textblock.create(null, schema.text("new")));
};

const move: Act = (edit, random) => {
  const { pos, node } = blockAt(edit, random);
  edit.delete(pos, pos + node.nodeSize);
  const before = below(random, edit.doc.childCount + 1);
  edit.insert(edit.doc.children.slice(0, before).reduce((sum, { nodeSize }) => sum + nodeSize, 0), node);
};

const PLAN = "# Plan\n\nWe ship it\n\n- one\n- two\n\n| a | b |\n|---|---|\n| c | d |\n\n---\n\nThe end";

/** Seeds far apart: the first number drawn from a small seed is near 0, so each would make one change only. */
const SEEDS = Array.from({ length: 400 }, (_, at) => at * 104_729);

const unnamed = (doc: Node): string => JSON.stringify(doc.toJSON(), (key, value: unknown) => (key === "id" ? undefined : value));
const doneSome = (doc: Node, { acts, most, random }: { acts: readonly Act[]; most: number; random: Random }): Transform => {
  const edit = new Transform(doc);
  Array.from({ length: 1 + below(random, most) }).forEach(() => { acts[below(random, acts.length)]?.(edit, random); });
  return edit;
};

test.each<[string, number, Act[]]>([
  ["types, cuts, joins and splits", 3, [type, cut, join, split]],
  ["takes out, adds and turns blocks", 3, [remove, turn, add, type, cut]],
  ["moves a block", 1, [move]],
  ["moves blocks and changes them", 4, [move, move, type, cut, turn, remove, add, split]],
])("[PROSE-36] [PROSE-38] what is suggested by one who %s is all of it when accepted and none of it when rejected", (...[, most, acts]) => {
  for (const seed of SEEDS) {
    const [random, doc] = [seeded(seed), withIds(docFrom(PLAN), counting())];
    const edit = doneSome(doc, { acts, most, random });
    const suggestion = proposed(edit, { by: ANN, random: counting() }).edit.doc;

    expect([seed, unnamed(decidedOn(suggestion, true))]).toStrictEqual([seed, unnamed(edit.doc)]);
    expect([seed, decidedOn(suggestion, false).toJSON()]).toStrictEqual([seed, doc.toJSON()]);
    expect([...suggestionsIn(decidedOn(suggestion, true)).keys()]).toStrictEqual([]);
  }
});

/** What an op does to a document, done as it is, and suggested and then accepted or rejected. */
const waysOf = (doc: Node, op: DocOp): Record<"done" | "accepted" | "rejected", string> => {
  const [done, suggested] = [editedBy(doc, { ops: [op], suggest: false }), editedBy(doc, { ops: [op], suggest: true })];
  return { done: shown(done), accepted: shown(decidedOn(suggested, true)), rejected: shown(decidedOn(suggested, false)) };
};

test.each<[string, DocOp]>([
  ["merges cells of a row", { op: "set", target: CELL, colspan: 2 }],
  ["merges cells of a column", { op: "set", target: CELL, rowspan: 2 }],
  ["merges three cells", { op: "set", target: { ...CELL, col: 1 }, colspan: 3 }],
  ["merges cells that begin with an empty one", { op: "set", target: { ...CELL, row: 1, col: 1 }, colspan: 2 }],
  ["writes in a cell", { op: "replace", target: CELL, content: { text: "x" }, force: true }],
  ["adds a row", { op: "insert", at: { blocks: ["a0"], row: 1 }, side: "after", content: { markdown: "| x | y | z |" } }],
  ["adds a column", { op: "insert", at: { blocks: ["a0"], col: 1 }, side: "before", content: { markdown: "x" } }],
  ["removes a row", { op: "delete", target: { blocks: ["a0"], row: 2 }, force: true }],
  ["removes a column", { op: "delete", target: { blocks: ["a0"], col: 2 }, force: true }],
  ["writes the table anew", { op: "replace", target: { blocks: ["a0"] }, content: { markdown: "| a | e |\n|---|---|\n| c | x |\n| new | i |" }, force: true }],
])("[PROSE-36] [PROSE-38] a suggestion that %s is all done when accepted and not at all when rejected", (...[, op]) => {
  const doc = withIds(docFrom(GRID), seeded(9));
  const [done, suggested] = [editedBy(doc, { ops: [op], suggest: false }), editedBy(doc, { ops: [op], suggest: true })];

  expect(decidedOn(suggested, true).toJSON()).toStrictEqual(done.toJSON());
  expect(decidedOn(suggested, false).toJSON()).toStrictEqual(doc.toJSON());
});

test("[PROSE-36] [PROSE-38] removing the first row of a merged cell proposes the cell in the next one, and is all done when accepted and not at all when rejected", () => {
  const doc = editedBy(withIds(docFrom(GRID), seeded(9)), { ops: [{ op: "set", target: CELL, rowspan: 2 }], suggest: false });
  const { done, accepted, rejected } = waysOf(doc, { op: "delete", target: { blocks: ["a0"], row: 2 }, force: true });

  expect([accepted, rejected]).toStrictEqual([done, shown(doc)]);
});

const twin = (text: string): Node => schema.node("textblock", { id: "same1" }, [schema.text(text, [schema.mark("ins", { s: "aaaaa", by: "v-ann" })])]);

test("[PROSE-36] [PROSE-38] blocks that have one name for a moment keep their suggestions when one of them moves", () => {
  const doc = schema.node("doc", null, [twin("one"), schema.node("divider", { id: "line1" }), twin("two")]);
  const edit = new Transform(doc).delete(0, 5);
  edit.insert(edit.doc.content.size, twin("one"));
  settled(edit);

  expect(edit.doc.children.slice(1).map((node) => suggestionsIn(schema.node("doc", null, [node])).size)).toStrictEqual([1, 1]);
});

const cellOf = (column: string, [word, id = word]: [string, string?]): Node => schema.node("cell", { column }, [schema.node("textblock", { id }, [schema.text(word)])]);

const tableOf = (row: readonly Node[]): Node => schema.node("table", { id: "table" }, [schema.node("row", { id: "row01" }, row)]);

test("[DOC-67] a row with two cells of one column, as before a repair, gets a cell proposed and keeps the words of each", () => {
  const cells = [cellOf("first", ["one"]), cellOf("last1", ["two"]), cellOf("last1", ["three"])];
  const doc = schema.node("doc", null, [tableOf(cells)]);
  const asked = new Transform(doc).replaceWith(0, doc.content.size, tableOf([...cells, cellOf("new01", ["four"])]));
  const { edit } = proposed(asked, { by: ANN, random: counting() });

  expect(edit.doc.textContent).toBe("onetwothreefour");
  expect(suggestionsIn(edit.doc).size).toBe(1);
});

test("[DOC-67] two cells of one column with the same words are told apart by their blocks", () => {
  const [first, second] = [cellOf("first", ["one"]), cellOf("last1", ["two"])];
  const doc = schema.node("doc", null, [tableOf([first, second, cellOf("last1", ["two", "other"])])]);
  const asked = new Transform(doc).replaceWith(0, doc.content.size, tableOf([first, second, cellOf("last1", ["two!", "other"])]));
  const { edit } = proposed(asked, { by: ANN, random: counting() });

  expect(shown(decidedOn(edit.doc, true))).toBe(shown(asked.doc));
  expect(decidedOn(edit.doc, false).toJSON()).toStrictEqual(doc.toJSON());
});

test("[PROSE-36] a block that is suggested to move takes no words along from another, though two blocks have one id for now", () => {
  const blocks = [{ id: "twice", kind: "check", words: "one two" }, { id: "third", kind: "paragraph", words: "three" }, { id: "twice", kind: "paragraph", words: "one" }];
  const doc = schema.node("doc", null, blocks.map(({ id, kind, words }) => schema.node("textblock", { id, kind }, schema.text(words))));
  const third = doc.child(1);
  const asked = new Transform(doc);
  asked.delete(doc.child(0).nodeSize, doc.child(0).nodeSize + third.nodeSize).insert(0, third);
  const { edit } = proposed(asked, { by: ANN, random: counting() });

  expect(edit.doc.children.map(({ textContent, attrs }) => ({ id: String(attrs.id), kind: String(attrs.kind), words: textContent }))).toStrictEqual(blocks);
  expect(edit.doc.children.flatMap(coversIn).map(({ kind }) => kind)).toStrictEqual(["move"]);
});

test("[PROSE-36] what an agent writes inside a suggestion is no part of it, so a rejection leaves it", () => {
  const doc = withIds(docFrom("one two"), seeded(9));
  const suggested = editedBy(doc, { ops: [{ op: "insert", at: { find: "one" }, side: "after", content: { text: " abcd" } }], suggest: true });
  const typed = editedBy(suggested, { ops: [{ op: "insert", at: { find: "ab" }, side: "after", content: { text: "X" } }], suggest: false });

  expect(shown(decidedOn(typed, false))).toBe("paragraph1:oneX two");
});
