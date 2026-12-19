import { coversIn, proposed, schema } from "@agentpages/prose";
import type { Node } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import { expect, test } from "vitest";
import { decidedOn, shown } from "./support/proposals.ts";
import { counting, docFrom, withIds } from "./support/prose.ts";

const ANN = { s: "aaaaa", id: "v-ann", name: "Ann" };

const DOC = "one\n\ntwo words here\n\nthree";

type Edit = (edit: Transform) => Transform;

const turned = (edit: Transform, [pos, level]: [number, number | null]): Transform =>
  edit.setNodeMarkup(pos, null, { ...edit.doc.nodeAt(pos)?.attrs, kind: level === null ? "paragraph" : "heading", level: level ?? 1 });

const lastFirst: Edit = (edit) => {
  const last = edit.doc.child(2);
  return edit.delete(edit.doc.content.size - last.nodeSize, edit.doc.content.size).insert(0, last);
};

const proposalOf = ({ kind, fields }: { kind: string; fields: Record<string, unknown> }): unknown[] => [kind, fields.to ?? fields.after ?? null];

const proposalsOf = (doc: Node): string[] => doc.children.map((node) => `${node.textContent}: ${JSON.stringify(coversIn(node).map(proposalOf))}`);

test.each<[string, Edit, string[]]>([
  ["turns a block and turns it back", (edit) => turned(turned(edit, [0, 3]), [0, null]), ["one: []", "two words here: []", "three: []"]],
  ["turns a block twice, the second time to the level it had", (edit) => turned(turned(edit, [0, 3]), [0, 1]), ['one: [["set",{"kind":"heading"}]]', "two words here: []", "three: []"]],
  ["moves a block before the first and turns that", (edit) => turned(lastFirst(edit), [0, 2]), ["one: []", "two words here: []", 'three: [["set",{"kind":"heading","level":2}],["move",""]]']],
  ["moves a block after the first and turns the first", (edit) => turned(lastFirst(edit), [7, 2]), ['one: [["set",{"kind":"heading","level":2}]]', "two words here: []", 'three: [["move",""]]']],
  ["moves a block and rewords another where words go and where they come", (edit) => lastFirst(edit).replaceWith(13, 16, schema.text("2")).insert(25, schema.text("!")), ["one: []", "two2 words here!: []", 'three: [["move",""]]']],
  ["moves a block and rewords another in two places", (edit) => lastFirst(edit).insert(17, schema.text("long ")).insert(32, schema.text("!")), ["one: []", "two long words here!: []", 'three: [["move",""]]']],
])("[PROSE-36] [PROSE-38] what an author proposes of a block that %s is what they asked for when accepted and nothing when rejected", (...[, act, expected]) => {
  const doc = withIds(docFrom(DOC), counting());
  const asked = act(new Transform(doc));
  const suggestion = proposed(asked, ANN).edit.doc;

  expect(proposalsOf(suggestion)).toStrictEqual(expected);
  expect(shown(decidedOn(suggestion, true))).toBe(shown(asked.doc));
  expect(decidedOn(suggestion, false).toJSON()).toStrictEqual(doc.toJSON());
});

test("[PROSE-36] a changed copy of a block that an author puts in beside a move comes without the name of the block it copies", () => {
  const doc = withIds(docFrom(DOC), counting());
  const asked = lastFirst(new Transform(doc)).insert(doc.content.size, doc.child(0)).insert(doc.content.size + 4, schema.text("!"));
  const accepted = decidedOn(proposed(asked, ANN).edit.doc, true);

  expect(accepted.children.map(({ textContent, attrs }) => `${textContent} ${String(attrs.id)}`)).toStrictEqual(["three a2", "one a0", "two words here a1", "one! null"]);
});
