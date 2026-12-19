import { expect, test } from "vitest";
import type { Node } from "prosemirror-model";
import { commented, decided, edit, schema, suggestionsIn } from "@agentpages/prose";
import { Transform } from "prosemirror-transform";
import type { DocOp } from "@agentpages/protocol";
import { AGENT, counting, docFrom, markdownOf, NAMES, textOf, withIds } from "./support/prose.ts";
import { editedBy } from "./support/proposals.ts";

const ANN = { id: "v-ann", name: "Ann" };

const suggestedBy = (doc: Node, { by, ops }: { by: typeof ANN; ops: DocOp[] }): Node => {
  const result = edit(doc, { ops, random: counting(), names: NAMES, by, suggest: true });
  if (!("transform" in result)) throw new Error(result.refusal.message);
  return result.transform.doc;
};

const FRIDAY: DocOp = { op: "replace", target: { find: "Friday" }, content: { text: "Monday" } };

test("[PROSE-37] an agent's edit of a person's open suggestion is refused, with or without suggest, and of other words is not", () => {
  const doc = suggestedBy(docFrom("We ship on Friday. Tell Ana."), { by: ANN, ops: [FRIDAY] });
  const tries = [false, true].map((suggest) => edit(doc, { ops: [{ op: "delete", target: { find: "Monday" } }], random: counting(), names: NAMES, by: AGENT, suggest }));
  const elsewhere = edit(doc, { ops: [{ op: "replace", target: { find: "Ana" }, content: { text: "Bo" } }], random: counting(), names: NAMES, by: AGENT });

  expect(tries).toMatchObject([{ refusal: { error: "Conflict", code: "suggestion_open", opIndex: 0 } }, { refusal: { code: "suggestion_open" } }]);
  expect("transform" in elsewhere).toBe(true);
});

test("[PROSE-37] words an agent writes in a block that a person proposes to turn into a heading change nothing of that and are not refused", () => {
  const doc = suggestedBy(docFrom("We ship on Friday."), { by: ANN, ops: [{ op: "set", target: { blocks: ["a0"] }, kind: "heading", level: 2 }] });
  const result = edit(doc, { ops: [{ op: "insert", at: { find: "Friday" }, side: "after", content: { text: " soon" } }], random: counting(), names: NAMES, by: AGENT });

  expect("transform" in result).toBe(true);
});

test("[PROSE-37] an op over several blocks is refused where one of them holds a person's open suggestion, and says which", () => {
  const doc = suggestedBy(docFrom("Keep\n\nWe ship on Friday."), { by: ANN, ops: [FRIDAY] });
  const [s] = suggestionsIn(doc).keys();
  const result = edit(doc, { ops: [{ op: "format", target: { blocks: ["a0", "a1"] }, bold: true }], random: counting(), names: NAMES, by: AGENT });

  expect(result).toMatchObject({ refusal: { code: "suggestion_open", message: `Suggestion ${String(s)} of someone else is open there. Ask your person to accept or reject it first, or edit other words.` } });
});

test("[PROSE-36] the suggestions of a document are found by their ids with who made each, apart from its threads", () => {
  const move = { kind: "move", fields: { s: "s0002", by: "v-ben", name: null, after: "" } };
  const set = { kind: "set", fields: { s: "s0001", by: "v-ann", name: "Ann", to: { kind: "heading" } } };
  const doc = schema.node("doc", null, [schema.node("textblock", { id: "a0", spans: [set, { kind: "comment", fields: { thread: "t1" } }] }), schema.node("textblock", { id: "a1", spans: [move] })]);

  expect([...suggestionsIn(doc)]).toStrictEqual([["s0001", { s: "s0001", id: "v-ann", name: "Ann" }], ["s0002", { s: "s0002", id: "v-ben" }]]);
});

test("[PROSE-36] [PROSE-39] a person's suggestion reads with their name, and a block they remove whole is proposed whole", () => {
  const doc = suggestedBy(docFrom("Keep\n\nDrop this"), { by: ANN, ops: [{ op: "delete", target: { find: "Drop this" }, force: true }] });

  expect(markdownOf(doc)).toMatch(/^Keep\n<del s="\w+" by="Ann">Drop this<\/del>$/u);
  expect(textOf(doc, { kind: "outline" })).toMatch(/del=\w+ Drop this/u);
});

test("[PROSE-38] accepting what a suggestion removes, or rejecting what it adds, leaves no trace of it", () => {
  const doc = suggestedBy(docFrom("We ship on Friday.\n\nOld line"), { by: ANN, ops: [FRIDAY, { op: "delete", target: { find: "Old line" }, force: true }] });
  const [accepted, rejected] = [true, false].map((accept) => {
    const deciding = new Transform(doc);
    decided(deciding, { suggestion: "all", accept });
    return markdownOf(deciding.doc);
  });

  expect([accepted, rejected]).toStrictEqual(["We ship on Monday.", "We ship on Friday.\nOld line"]);
});

const refusalOf = (doc: Node, ops: DocOp[]): unknown => {
  const result = edit(doc, { ops, random: counting(), names: NAMES, by: ANN, suggest: true });
  return "refusal" in result ? result.refusal : "done";
};

test("[PROSE-11] [PROSE-36] an op that cannot be a suggestion is refused with the first such op, and says what can be", () => {
  const doc = docFrom("We ship on Friday.");
  const look: DocOp = { op: "set", target: { root: true }, font: "serif" };
  const bold: DocOp = { op: "format", target: { find: "ship" }, bold: true };

  expect([refusalOf(doc, [FRIDAY, look, bold]), refusalOf(doc, [bold])]).toStrictEqual([
    { error: "InvalidParams", code: "not_proposable", opIndex: 1, message: "This set cannot be a suggestion. Suggest an insert, a replace, a delete, a move or a set of blocks, or send it without suggest." },
    { error: "InvalidParams", code: "not_proposable", opIndex: 0, message: "This format cannot be a suggestion. Suggest an insert, a replace, a delete, a move or a set of blocks, or send it without suggest." },
  ]);
  expect(refusalOf(doc, [{ op: "set", target: { find: "ship" }, kind: "heading" }])).toBe("done");
});

const decidedBy = (doc: Node, op: DocOp): unknown => {
  const result = edit(doc, { ops: [op], random: counting(), names: NAMES, by: AGENT });
  return "refusal" in result ? result.refusal : markdownOf(result.transform.doc);
};

const none = (suggestion: string): unknown => ({ error: "Conflict", code: "suggestion_none", opIndex: 0, message: `ops[0]: No suggestion is ${suggestion}. Read the document for the ids after \`s=\`, \`ins=\`, \`del=\`, \`set=\` and \`move=\`.` });

test("[PROSE-11] [PROSE-38] a decision on a suggestion that the document does not have is refused, and says where the ids are", () => {
  const doc = suggestedBy(docFrom("We ship on Friday."), { by: ANN, ops: [FRIDAY] });

  expect(decidedBy(docFrom("We ship."), { op: "accept", suggestion: "all" })).toStrictEqual(none("all"));
  expect(decidedBy(doc, { op: "reject", suggestion: "other" })).toStrictEqual(none("other"));
  expect(decidedBy(doc, { op: "accept", suggestion: "all" })).toBe("We ship on Monday.");
});

test("[PROSE-35] an edit that takes every word of threads is refused, and names them all", () => {
  const once = commented(docFrom("Drop\n\nKeep"), { thread: "t1", on: { from: 1, to: 3 }, names: NAMES }).transform.doc;
  const doc = commented(once, { thread: "t2", on: { from: 2, to: 4 }, names: NAMES }).transform.doc;

  expect(decidedBy(doc, { op: "delete", target: { blocks: ["a0"] }, force: true })).toStrictEqual({
    error: "Conflict",
    code: "anchors_affected",
    message: 'This removes every word of the threads t1, t2. Edit around them, or, if you mean to, send detach: ["t1","t2"] on the op.',
  });
});

const withCovers = (node: Node, spans: unknown[]): Node => node.type.create({ ...node.attrs, spans }, node.content);

const movedAfter = (after: string): unknown => ({ kind: "move", fields: { s: "s0001", by: "v-ann", name: null, after } });

const THREAD = { kind: "comment", fields: { thread: "t1" } };

const acceptedOf = (blocks: readonly Node[]): string[] => {
  const deciding = new Transform(schema.node("doc", null, blocks));
  decided(deciding, { suggestion: "s0001", accept: true });
  return deciding.doc.children.map(({ textContent, attrs }) => `${textContent} ${JSON.stringify(attrs.spans)}`);
};

test("[PROSE-38] an accepted move puts a block after the one it names, with what else is said of it, and one whose place is gone or where it stands stays", () => {
  const blocks = docFrom("first\n\nsecond\n\nthird");
  const [first, second, third] = [blocks.child(0), blocks.child(1), blocks.child(2)];

  expect(acceptedOf([withCovers(first, [movedAfter("a1"), THREAD]), second])).toStrictEqual(["second null", `first ${JSON.stringify([THREAD])}`]);
  expect(acceptedOf([withCovers(first, [movedAfter("gone1")]), second])).toStrictEqual(["first null", "second null"]);
  expect(acceptedOf([first, withCovers(second, [movedAfter("a0")])])).toStrictEqual(["first null", "second null"]);
  expect(acceptedOf([withCovers(first, [movedAfter("a1")]), withCovers(second, [movedAfter("a2")]), third])).toStrictEqual(["third null", "second null", "first null"]);
});

test("[PROSE-38] a cell that an accepted move leaves without a block keeps an empty one", () => {
  const table = withIds(docFrom("| left | right |\n| - | - |"), counting());
  const right = table.child(0).child(0).child(1).child(0);
  const deciding = new Transform(table).setNodeAttribute(3, "spans", [movedAfter(String(right.attrs.id))]);
  decided(deciding, { suggestion: "all", accept: true });

  expect(textOf(deciding.doc, { kind: "document" })).toContain("|  | right<br><br>left |");
});

test("[PROSE-36] a suggestion says it changes letters, and a block it proposes in the place of another kind gets a name of its own", () => {
  const ops: DocOp[] = [{ op: "move", target: { blocks: ["a1"] }, at: { root: true }, side: "start" }, { op: "replace", target: { blocks: ["a0"] }, content: { markdown: "---" }, force: true }];
  const doc = withIds(docFrom("one\n\nend"), counting());
  const result = edit(doc, { ops, random: counting(), names: NAMES, by: ANN, suggest: true });

  expect(result).toMatchObject({ says: "letters" });
  expect(editedBy(doc, { ops, suggest: true }).children.map(({ type, attrs }) => `${type.name} ${typeof attrs.id}`)).toStrictEqual(["textblock string", "textblock string", "divider string"]);
});

const BY_ANN = { s: "s0001", by: "v-ann", name: "Ann" };

const cellOf = (column: string, spans: unknown[] | null): Node => schema.node("cell", { column, spans }, [schema.node("textblock", { id: `b${column}` }, schema.text(column))]);

test("[PROSE-39] the outline says what is proposed of a block, and what is said of a row or a cell and not of what holds it", () => {
  const [ins, thread] = [{ kind: "ins", fields: BY_ANN }, { kind: "comment", fields: { thread: "t9" } }];
  const doc = schema.node("doc", null, [
    schema.node("textblock", { id: "a0", spans: [{ kind: "set", fields: { ...BY_ANN, to: { kind: "heading" } } }] }, schema.text("one")),
    schema.node("textblock", { id: "a1", spans: [{ kind: "move", fields: { ...BY_ANN, after: "a0" } }] }, schema.text("two")),
    schema.node("table", { id: "t1", spans: [ins] }, [
      schema.node("row", { id: "r1", spans: [ins] }, [cellOf("c1", [ins]), cellOf("c2", null)]),
      schema.node("row", { id: "r2", spans: [ins, thread] }, [cellOf("c1", [ins, thread]), cellOf("c2", [{ kind: "comment", fields: { thread: "t8" } }])]),
    ]),
  ]);

  expect(textOf(doc, { kind: "outline" }).replaceAll(/ [\da-f]{8}/gu, "").split("\n").slice(1)).toStrictEqual([
    '@a0 set=s0001{"kind":"heading"} one',
    "@a1 move=s0001 after=a0 two",
    "@t1 ins=s0001 (row 2: comment=t9) (row 2 col 2: comment=t8) | c1 | c2 | (2 rows)",
  ]);
});

test("[PROSE-39] a thread on a cell of one row and the whole of the next shows on that cell and on that row, once each", () => {
  const thread = { kind: "comment", fields: { thread: "t9" } };
  const doc = schema.node("doc", null, [
    schema.node("table", { id: "t1", spans: null }, [
      schema.node("row", { id: "r1", spans: null }, [cellOf("c1", null), cellOf("c2", [thread])]),
      schema.node("row", { id: "r2", spans: [thread] }, [cellOf("c1", [thread]), cellOf("c2", [thread])]),
    ]),
  ]);

  expect(textOf(doc, { kind: "outline" }).replaceAll(/ [\da-f]{8}/gu, "").split("\n").slice(1)).toStrictEqual([
    "@t1 (row 2: comment=t9) (row 1 col 2: comment=t9) | c1 | c2 | (2 rows)",
  ]);
});
