import { edit, hashOf, printMarkdown, schema } from "@agentpages/prose";
import type { DocOp, DocTarget } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { bare, blockTo, deleted, hash, left, plan, planWith, rewordedTo, shapes, tiny, without } from "./support/prose-plan.ts";
import { containing, counting, docFrom, done, matching, NAMES, refused, AGENT } from "./support/prose.ts";

test("[PROSE-5] what is inserted beside something stays beside what replaces it", () => {
  const adds = (["before", "after"] as const).map((side): DocOp => ({ op: "insert", at: { blocks: ["a8"] }, side, content: { markdown: side } }));
  const replace = blockTo("a8", { markdown: "x\n\ny" });
  const remove: DocOp = { op: "delete", target: { blocks: ["a8"] }, force: true };

  expect(left(replace, ...adds)).toStrictEqual(planWith(8, 1, "before", "x", "y", "after"));
  expect(left(...adds, replace)).toStrictEqual(planWith(8, 1, "before", "x", "y", "after"));
  expect(left(remove, ...adds.toReversed())).toStrictEqual(planWith(8, 1, "before", "after"));
});

test("[PROSE-5] ops are done at once, on the document as it was", () => {
  expect(shapes(done(docFrom("a b"), rewordedTo("a", "b"), rewordedTo("b", "a")).doc)).toStrictEqual(["b a"]);
  expect(shapes(done(docFrom("a a"), ...[1, 2].map((nth): DocOp => ({ op: "replace", target: { find: "a", nth }, content: { text: "Small" } }))).doc)).toStrictEqual(["Small Small"]);
  expect(left({ op: "delete", target: { blocks: ["a0", "a10"] }, force: true }, tiny)).toStrictEqual(planWith(8, 1, "Small").slice(1, -1));
});

test("[PROSE-5] words are deleted with a space of theirs", () => {
  expect(without("a b c", "b")).toStrictEqual(["a c"]);
  expect(without("a b c", "a")).toStrictEqual(["b c"]);
  expect(without("a b c", "c")).toStrictEqual(["a b"]);
  expect(without("a b.", "b")).toStrictEqual(["a."]);
  expect(without("a b, c", "b")).toStrictEqual(["a, c"]);
  expect(without("abc", "b")).toStrictEqual(["ac"]);
  expect(without("a bc", "b")).toStrictEqual(["a c"]);
  expect(without("ab c", "b")).toStrictEqual(["a c"]);
  expect(without("ab.", "b")).toStrictEqual(["a."]);
  expect(without("ab, c d", "b")).toStrictEqual(["a, c d"]);
  expect(without("x\n\na b", "a")).toStrictEqual(["x", "b"]);
  expect(done(docFrom("a b c"), { op: "delete", target: { find: "c" } })).toMatchObject({ doc: docFrom("a b"), notices: [] });
  expect(without("a b. c", "b. c")).toStrictEqual(["a"]);
});

test("[PROSE-5] words that are all of a block go with the block, and with nothing under it", () => {
  expect(left({ op: "delete", target: { find: "Tiny" }, ifHash: hash(8) })).toStrictEqual(planWith(8, 1));
  expect(left({ op: "delete", target: { find: "Book the room" }, force: true })).toStrictEqual(planWith(2, 1));
  expect(refused(plan(), { op: "delete", target: { find: "Tiny" } }).code).toBe("guard_missing");
});

test("[PROSE-5] blocks are deleted with what they hold", () => {
  const { doc, text } = done(plan(), { op: "delete", target: { blocks: ["a8", "a2"] }, ifHash: [hash(2, 3), hash(8)] });

  expect(shapes(doc)).toStrictEqual(planWith(8, 1).toSpliced(2, 2));
  expect(text).toBe("@gone a2\n@gone a3\n@gone a8");
  expect(shapes(done(plan(), { op: "delete", target: { blocks: ["a3", "a2"] }, force: true }).doc)).toStrictEqual(planWith(2, 2));
  expect(left({ op: "delete", target: { root: true }, ifHash: hashOf(plan().children) })).toStrictEqual([]);
});

test.each<DocOp>([
  { op: "replace", target: { blocks: ["a6"] }, content: { markdown: "Filled" } },
  { op: "delete", target: { blocks: ["a6"] } },
  { op: "insert", at: { blocks: ["a8"] }, side: "after", content: { markdown: "x" } },
])("[PROSE-9] a pending block needs no guard", (op) => {
  expect(done(plan(), op).notices).toStrictEqual([]);
});

test("[PROSE-9] an empty paragraph needs no guard, but any other empty block does", () => {
  const doc = schema.node("doc", null, [schema.nodes.textblock.create({ id: "e" }), schema.nodes.textblock.create({ id: "q", kind: "quote" })]);

  expect(shapes(done(doc, { op: "delete", target: { blocks: ["e"] } }).doc)).toStrictEqual([">"]);
  expect(refused(doc, { op: "delete", target: { blocks: ["q"] } }).code).toBe("guard_missing");
  expect(refused(doc, { op: "delete", target: { blocks: ["e", "q"] } }).code).toBe("guard_missing");
  expect(refused(doc, { op: "delete", target: { root: true } }).code).toBe("guard_missing");
  expect(shapes(done(schema.node("doc", null, [doc.child(0)]), { op: "replace", target: { root: true }, content: { markdown: "x" } }).doc)).toStrictEqual(["x"]);
  expect(shapes(done(schema.node("doc"), { op: "replace", target: { root: true }, content: { markdown: "x" } }).doc)).toStrictEqual(["x"]);
});

test("[PROSE-9] a whole block that changed since it was read is refused, with what it is now", () => {
  expect(refused(plan(), deleted("00000000"))).toStrictEqual({
    error: "Conflict",
    code: "guard_mismatch",
    opIndex: 0,
    message: `ops[0]: This changed, by somebody or by an edit of yours, since the read your ifHash is from, and current has what it says now. If your change still fits that, send ifHash: "${hash(8)}". If not, change your content first.`,
    current: `@a8 ${hash(8)}\nTiny`,
  });
  expect(refused(plan(), deleted([])).code).toBe("guard_mismatch");
  expect(refused(plan(), { op: "delete", target: { blocks: ["a8", "a1"] }, ifHash: [hash(8)] }).code).toBe("guard_mismatch");
  expect(refused(plan(), { op: "delete", target: { blocks: ["a2"] }, ifHash: hash(2) })).toMatchObject({ code: "guard_mismatch" });
  expect(refused(plan(), { op: "replace", target: { root: true }, content: { markdown: "" }, ifHash: hash(8) }).code).toBe("guard_mismatch");
});

test("[PROSE-11] a refusal is never long", () => {
  const long = docFrom("word ".repeat(1000));
  const { current } = refused(long, { op: "delete", target: { blocks: ["a0"] } });

  expect(current).toHaveLength(2030);
  expect(current).toMatch(/…\n\(cut: doc_read has the rest\)$/u);
  expect(refused(docFrom("a".repeat(1987)), { op: "delete", target: { blocks: ["a0"] } }).current).toMatch(/a$/u);
});

test("[PROSE-7] an edit says which blocks are new, changed or gone, and what each has now", () => {
  const { text } = done(plan(), { op: "insert", at: { blocks: ["a3"] }, side: "end", content: { markdown: "- deep" } }, tiny, { op: "delete", target: { blocks: ["a6"] } });

  expect(bare(text)).toMatch(/^@a2 - Book the room\n@a3 {3}- Ask Ana\n@[a-z]\w{4} {5}- deep\n@a8 Small\n@gone a6$/u);
});

test("[PROSE-10] an edit that changes nothing is refused, and says that it is done already", () => {
  const refusal = { error: "InvalidParams", code: "no_change", message: "This changes nothing: the document says already what you send. If that is what you want, it is done." };

  expect(refused(plan(), { op: "insert", at: { root: true }, side: "end", content: { markdown: "" } })).toMatchObject(refusal);
  expect(refused(plan(), { op: "replace", target: { find: "Tiny" }, content: { text: "Tiny" } })).toMatchObject(refusal);
  expect(refused(plan(), { op: "move", target: { blocks: ["a1"] }, at: { blocks: ["a0"] }, side: "start" })).toMatchObject(refusal);
});

test("[PROSE-8] what Markdown cannot say is a notice, once", () => {
  const add: DocOp = { op: "insert", at: { root: true }, side: "end", content: { markdown: "<u>" } };
  const inItem: DocOp = { op: "insert", at: { blocks: ["a2"] }, side: "end", content: { markdown: "<u>" } };

  expect(done(plan(), add, inItem).notices).toStrictEqual(["Not supported, so this is plain text: <u>"]);
  expect(done(plan(), inItem).notices).toHaveLength(1);
  expect(done(schema.node("doc"), add).notices).toHaveLength(1);
  expect(done(plan(), { op: "replace", target: { find: "Tiny" }, content: { markdown: "<u>" } }).notices).toHaveLength(1);
  expect(done(plan(), { op: "replace", target: { find: "Tiny" }, content: { markdown: "# <u>" } }).notices).toHaveLength(1);
  expect(done(plan(), { op: "replace", target: { blocks: ["a6"] }, content: { markdown: "<u>" } }).notices).toHaveLength(1);
  expect(done(plan(), { op: "replace", target: { root: true }, force: true, content: { markdown: "**<u>**" } }).notices).toHaveLength(1);
});

test("[PROSE-11] a defect is not a refusal", () => {
  const broken: DocOp = {
    op: "delete",
    get target(): DocTarget {
      throw new TypeError("broken");
    },
  };

  expect(() => edit(plan(), { ops: [broken], random: counting(), names: NAMES, by: AGENT })).toThrow(TypeError);
  expect(() => edit(plan(), { ops: [{ op: "delete", target: { blocks: [] } }], random: counting(), names: NAMES, by: AGENT })).toThrow("An op names at least one block.");
});

/** A document and some ops on its blocks. */

/** What an edit leaves: what there was, when it was refused for ops on the same thing. */

test("[PROSE-5] a document can be written as Markdown and put in another", () => {
  expect(printMarkdown(done(schema.node("doc"), { op: "insert", at: { root: true }, side: "start", content: { markdown: printMarkdown(plan().children) } }).doc.children)).toBe(
    printMarkdown(plan().children),
  );
});

test.each<[DocOp, DocOp]>([
  [tiny, tiny],
  [tiny, { op: "delete", target: { blocks: ["a8"] }, force: true }],
  [{ op: "delete", target: { blocks: ["a8"] }, force: true }, tiny],
  [{ op: "delete", target: { root: true }, force: true }, tiny],
  [{ op: "insert", at: { find: "Tin" }, side: "after", content: { text: "x" } }, tiny],
  [{ op: "delete", target: { blocks: ["a1", "a8"] }, force: true }, tiny],
  [tiny, { op: "delete", target: { blocks: ["a1", "a8"] }, force: true }],
])("[PROSE-11] ops on the same thing are refused", (first, second) => {
  expect(refused(plan(), { op: "insert", at: { root: true }, side: "start", content: { text: "x" } }, first, second)).toStrictEqual({
    error: "InvalidParams",
    code: "overlap",
    opIndex: 2,
    message: "ops[1] and ops[2] change the same words or blocks. Make them one op, or send one after the other.",
  });
});

test("[ERR-3] every op that is refused is named, with the text that each needs, and the code is of the first", () => {
  const refusal = refused(plan(), { op: "delete", target: { blocks: ["a8"] } }, tiny, { op: "delete", target: { find: "nowhere" } }, { op: "delete", target: { blocks: ["a6", "a1"] } });

  expect(refusal).toMatchObject({ error: "InvalidParams", code: "guard_missing", opIndex: 0 });
  expect(refusal.message.split("\n- ").map((line) => line.split(":")[0])).toStrictEqual(["Nothing was done. Put these 3 right and call again", "ops[0]", "ops[2]", "ops[3]"]);
  expect(refusal.current).toMatch(/^@a8 [0-9a-f]{8}\nTiny\n\n@a0 [0-9a-f]{8} # Launch plan\n[\s\S]*\n\n@a1 [0-9a-f]{8}\nWe ship/u);
});

test("[PROSE-5] either every op is done or none", () => {
  expect(refused(plan(), tiny, { op: "delete", target: { find: "nowhere" } })).toMatchObject({ code: "find_none", opIndex: 1 });
});

test("[PROSE-9] a whole block that is changed without a guard is refused, with what to send", () => {
  expect(refused(plan(), tiny, { op: "delete", target: { blocks: ["a2"] } })).toStrictEqual({
    error: "InvalidParams",
    code: "guard_missing",
    opIndex: 1,
    message: `ops[1]: This takes whole blocks away, and current has what they say. If all of that may go, send ifHash: "${hash(2, 3)}".`,
    current: `@a2 ${hash(2, 3)}\n- Book the room\n@a3 ${hash(3)}\n  - Ask Ana`,
  });
  expect(refused(plan(), { op: "delete", target: { blocks: ["a8", "a2"] }, force: false }).message).toContain(`send ifHash: ["${hash(2, 3)}","${hash(8)}"].`);
  expect(refused(plan(), { op: "replace", target: { root: true }, content: { markdown: "x" } })).toMatchObject({
    message: containing(`send ifHash: "${hashOf(plan().children)}".`),
    current: matching(/^@a0 [0-9a-f]{8}\n# Launch plan\n@a1 /u),
  });
});

test("[PROSE-9] a delete of all the words of a block is refused with the block and its hash", () => {
  expect(refused(plan(), { op: "delete", target: { find: "Tiny" } })).toMatchObject({ current: `@a8 ${hash(8)}\nTiny`, message: expect.stringContaining(`"${hash(8)}"`) as unknown });
});

test("[PROSE-6] letters as they are win from letters in another case, in parts of words too", () => {
  expect(shapes(done(docFrom("others Them"), { op: "replace", target: { find: "the" }, content: { text: "x" } }).doc)).toStrictEqual(["oxrs Them"]);
});
