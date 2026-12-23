import { coversIn, proposed, schema } from "@agentpages/prose";
import { Fragment, type Node, Slice } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import { expect, test } from "vitest";
import { decidedOn, suggestionOf } from "./support/proposals.ts";
import { counting, docFrom, withIds } from "./support/prose.ts";
import type { Edit } from "./support/suggested.ts";

const DOC = "one\n\ntwo words here\n\nthree";

const turned = (edit: Transform, [pos, level]: [number, number | null]): Transform =>
  edit.setNodeMarkup(pos, null, { ...edit.doc.nodeAt(pos)?.attrs, kind: level === null ? "paragraph" : "heading", level: level ?? 1 });

const lastFirst: Edit = (edit) => {
  const last = edit.doc.child(2);
  return edit.delete(edit.doc.content.size - last.nodeSize, edit.doc.content.size).insert(0, last);
};

const proposalOf = ({ kind, fields }: { kind: string; fields: Record<string, unknown> }): unknown[] => [kind, fields.to ?? fields.after ?? null];

const proposalsOf = (doc: Node): string[] => doc.children.map((node) => `${node.textContent}: ${JSON.stringify(coversIn(node).map(proposalOf))}`);

const putBack = (side: "before" | "after"): Edit => (edit) => {
  const third = edit.doc.child(2);
  const ends = side === "before" ? [third, schema.nodes.textblock.create()] : [schema.nodes.textblock.create(), third];
  const [from, openStart, openEnd] = side === "before" ? [5, 0, 1] : [4, 1, 0];
  return edit.delete(21, 28).replace(from, from + 1, new Slice(Fragment.from(ends), openStart, openEnd));
};

test.each<[string, Edit, string[]]>([
  ["turns a block and turns it back", (edit) => turned(turned(edit, [0, 3]), [0, null]), ["one: []", "two words here: []", "three: []"]],
  ["turns a block twice, the second time to the level it had", (edit) => turned(turned(edit, [0, 3]), [0, 1]), ['one: [["set",{"kind":"heading"}]]', "two words here: []", "three: []"]],
  ["moves a block before the first and turns that", (edit) => turned(lastFirst(edit), [0, 2]), ["one: []", "two words here: []", 'three: [["set",{"kind":"heading","level":2}],["move",""]]']],
  ["moves a block after the first and turns the first", (edit) => turned(lastFirst(edit), [7, 2]), ['one: [["set",{"kind":"heading","level":2}]]', "two words here: []", 'three: [["move",""]]']],
  ["moves a block and rewords another where words go and where they come", (edit) => lastFirst(edit).replaceWith(13, 16, schema.text("2")).insert(25, schema.text("!")), ["one: []", "two2 words here!: []", 'three: [["move",""]]']],
  ["puts a block back whole beside the end of a block that the edit closes", putBack("after"), ["one: []", 'two words here: [["move","a2"]]', "three: []"]],
  ["puts a block back whole beside the start of a block that the edit opens anew", putBack("before"), ["one: []", 'two words here: [["del",null]]', "three: []", 'two words here: [["ins",null]]']],
  ["splits a block and keeps its name on both halves", (edit) => edit.split(9, 1, [{ type: schema.nodes.textblock, attrs: edit.doc.child(1).attrs }]), ["one: []", 'two: [["ins",null]]', " words here: []", "three: []"]],
  ["moves a block before the first and writes one before that", (edit) => lastFirst(edit).insert(0, schema.nodes.textblock.create(null, schema.text("new"))), ['new: [["ins",null]]', "one: []", "two words here: []", 'three: [["move","eytz4"]]']],
  ["writes at the start of a block and splits it after what it wrote", (edit) => edit.insert(6, schema.text("x")).split(7, 1, [{ type: schema.nodes.textblock, attrs: { ...edit.doc.child(1).attrs, id: null } }]), ["one: []", 'x: [["ins",null]]', "two words here: []", "three: []"]],
  ["moves a block and rewords another in two places", (edit) => lastFirst(edit).insert(17, schema.text("long ")).insert(32, schema.text("!")), ["one: []", "two long words here!: []", 'three: [["move",""]]']],
])("[PROSE-36] [PROSE-38] what an author proposes who %s is what they asked for when accepted and nothing when rejected", (...[, act, expected]) => {
  const { suggestion, decided, wanted } = suggestionOf(withIds(docFrom(DOC), counting()), act);

  expect(proposalsOf(suggestion)).toStrictEqual(expected);
  expect(decided).toStrictEqual(wanted);
});

test("[PROSE-36] a changed copy of a block that an author puts in beside a move comes without the name of the block it copies", () => {
  const doc = withIds(docFrom(DOC), counting());
  const { suggestion } = suggestionOf(doc, (edit) => lastFirst(edit).insert(doc.content.size, doc.child(0)).insert(doc.content.size + 4, schema.text("!")));
  const accepted = decidedOn(suggestion, true);

  expect(accepted.children.map(({ textContent, attrs }) => `${textContent} ${String(attrs.id)}`)).toStrictEqual(["three a2", "one a0", "two words here a1", "one! null"]);
});


test("[PROSE-36] a block that an author puts into a table they write, out of its place, is a copy there without its name", () => {
  const doc = withIds(docFrom(DOC), counting());
  const { suggestion } = suggestionOf(doc, (edit) => edit.delete(21, 28).insert(0, schema.node("table", null, [schema.node("row", null, [schema.node("cell", null, [doc.child(2)])])])));
  const ids: unknown[] = [];
  suggestion.descendants((node) => {
    ids.push(`${node.textContent} ${String(node.attrs.id)}`);
    return !node.isTextblock;
  });

  expect(ids).toStrictEqual(["three eytz4", "three bn58t", "three undefined", "three null", "one a0", "two words here a1", "three a2"]);
});

test("[PROSE-36] what a document looks like and what its blocks and cells are named change at once in a suggestion", () => {
  const doc = withIds(docFrom(`${DOC}\n\n| a |\n|---|\n| b |`), counting());
  const asked = new Transform(doc).setDocAttribute("font", "serif").setNodeAttribute(0, "id", "x9").setNodeAttribute(30, "column", "c9");
  const { edit } = proposed(asked, { by: { s: "aaaaa", id: "v-ann", name: "Ann" }, random: counting() });

  expect([edit.doc.attrs.font, edit.doc.child(0).attrs.id, edit.doc.nodeAt(30)?.attrs.column, coversIn(edit.doc.child(0))]).toStrictEqual(["serif", "x9", "c9", []]);
});
