import { coversIn, schema, settled } from "@agentpages/prose";
import type { Node } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import { expect, test } from "vitest";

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

test("[PROSE-36] a block split in two ends as it did: the suggestion on its end goes with the second", () => {
  const edit = new Transform(schema.node("doc", null, [block("a0", "one two")])).split(4);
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
