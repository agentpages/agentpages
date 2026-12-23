import { coversIn, decided, proposed, schema } from "@agentpages/prose";
import { expect, test } from "vitest";
import { Transform } from "prosemirror-transform";
import type { Node } from "prosemirror-model";
import { counting } from "./support/prose.ts";

const ANN = { s: "aaaaa", by: "v-ann", name: "Ann" };

const BEN_INS = { kind: "ins", fields: { s: "bbbbb", by: "v-ben", name: "Ben" } };

const ANN_INS = { kind: "ins", fields: ANN };

const comment = (thread: string): unknown => ({ kind: "comment", fields: { thread } });

const blockOf = ([id, words, spans = []]: [string, string, unknown[]?]): Node =>
  schema.node("textblock", { id, spans: spans.length === 0 ? null : spans }, words === "" ? [] : [schema.text(words)]);

const docOf = (blocks: Node[]): Node => schema.node("doc", null, blocks);

const rejected = (doc: Node): Node => {
  const deciding = new Transform(doc);
  decided(deciding, { suggestion: "aaaaa", accept: false });
  return deciding.doc;
};

const linesOf = (doc: Node): string[] =>
  doc.children.map((node) => `${String(node.attrs.id)} ${node.textContent} ${coversIn(node).map(({ kind, fields }) => `${kind} ${String(fields.s ?? fields.thread)}`).join(",")}`);

test.each<[string, Node, string[]]>([
  ["before a divider", docOf([blockOf(["a0", "keep", [ANN_INS]]), schema.node("divider", { id: "d1" })]), ["a0 keep ", "d1  "]],
  ["at the end of the document", docOf([blockOf(["a0", "x"]), blockOf(["a1", "keep", [ANN_INS]])]), ["a0 x ", "a1 keep "]],
])("[PROSE-38] a block whose end someone proposed stays without it when rejected where no block follows it to take its words: %s", (...[, doc, lines]) => {
  expect(linesOf(rejected(doc))).toStrictEqual(lines);
});

const rowOf = (id: string, [spans, block]: [unknown[], Node]): Node => schema.node("row", { id, spans: spans.length === 0 ? null : spans }, [schema.node("cell", { column: "c1", spans: spans.length === 0 ? null : spans }, [block])]);

const tableOf = (rows: Node[]): Node => docOf([schema.node("table", { id: "t1" }, rows)]);

const rowsOf = (doc: Node): string[] => {
  const rows: string[] = [];
  doc.descendants((node) => {
    if (node.type.name === "row") rows.push(`${String(node.attrs.id)} ${node.textContent} ${String(coversIn(node).length)}`);
    return node.type.name !== "row";
  });
  return rows;
};

test("[PROSE-38] a proposed row stays without what is proposed of it when rejected where it holds an empty block that nobody proposed", () => {
  const doc = tableOf([rowOf("r0", [[], blockOf(["b0", "a"])]), rowOf("r1", [[ANN_INS], blockOf(["b1", ""])])]);

  expect(rowsOf(rejected(doc))).toStrictEqual(["r0 a 0", "r1  0"]);
});

test("[PROSE-38] [PROSE-62] the words of a block whose proposed end is rejected begin the next block, with the threads of both and what is proposed of the next", () => {
  const doc = docOf([blockOf(["a0", "ab", [ANN_INS, BEN_INS, comment("t1")]]), blockOf(["a1", "cd", [comment("t2"), { ...BEN_INS, kind: "del" }, { kind: "set", fields: { ...BEN_INS.fields, to: { kind: "heading" } } }]])]);

  expect(linesOf(rejected(doc))).toStrictEqual(["a0 abcd comment t1,comment t2,del bbbbb"]);
});

test("[PROSE-36] [PROSE-38] [PROSE-62] what an author takes out of a block they proposed, up into the next block, is taken out at once, the rest stays theirs, and a rejection brings back the next block with its id", () => {
  const doc = docOf([blockOf(["a0", "Alpha"]), blockOf(["a1", "Beta"])]);
  const first = proposed(new Transform(doc).insert(7, schema.node("textblock", { id: "n1" }, schema.text("New words"))), { by: { ...ANN, id: "v-ann" }, random: counting() }).edit.doc;
  const again = proposed(new Transform(first).delete(12, 21), { by: { ...ANN, id: "v-ann" }, random: counting() }).edit.doc;
  const deciding = [true, false].map((accept) => {
    const decision = new Transform(again);
    decided(decision, { suggestion: "all", accept });
    return decision.doc.children.map((node) => `${String(node.attrs.id)} ${node.textContent}`);
  });

  expect(deciding).toStrictEqual([["a0 Alpha", "n1 New ta"], ["a0 Alpha", "a1 Beta"]]);
});

test("[PROSE-62] an accepted join of two blocks leaves the first with its id, and the threads on the second on it", () => {
  const doc = docOf([blockOf(["a0", "ab", [comment("t1")]]), blockOf(["a1", "cd", [comment("t2")]])]);
  const joined = proposed(new Transform(doc).delete(3, 5), { by: { ...ANN, id: "v-ann" }, random: counting() }).edit.doc;
  const deciding = new Transform(joined);
  decided(deciding, { suggestion: "all", accept: true });

  expect(linesOf(deciding.doc)).toStrictEqual(["a0 abcd comment t1,comment t2"]);
});
