import { hashOf, schema } from "@agentpages/prose";
import type { DocOp } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { bare, blockTo, hash, left, plan, planWith, rewordedTo, shapes } from "./support/prose-plan.ts";
import { docFrom, done, idsIn, matching, refused } from "./support/prose.ts";

test("[PROSE-18] replacing text changes only the letters that differ", () => {
  const { transform, text, notices } = done(plan(), { op: "replace", target: { find: "Friday" }, content: { text: "Monday" } });

  expect(shapes(transform.doc)).toStrictEqual(planWith(1, 1, "We ship on  Monday:bold  if the checks pass."));
  expect(transform.steps.map((step): unknown => step.toJSON())).toMatchObject([{ from: 25, to: 28, slice: { content: [{ text: "Mon", marks: [{ type: "bold" }] }] } }]);
  expect(text).toBe(`@a1 ${hashOf([transform.doc.child(1)])} We ship on Monday if the checks pass.`);
  expect(notices).toStrictEqual([]);
});

const rewordings: [string, string, string, number][] = [
  ["a b c", "a x c", "a x c", 1],
  ["a b c d e", "a x c y e", "a x c y e", 2],
  ["a b", "a b c", "a b c", 1],
  ["a b", "z a b", "z a b", 1],
  ["a b c", "a c", "a c", 1],
  ["a b c", "a b", "a b", 1],
  ["abc", "abxc", "abxc", 1],
  ["abc", "abcd", "abcd", 1],
  ["abc", "ac", "ac", 1],
  ["aa", "aaa", "aaa", 1],
  ["a", "", "", 1],
  ["a😀b", "a😁b", "a😁b", 1],
  ["a", "a\nb", "a|b", 1],
];

test.each(rewordings)("[PROSE-18] %j becomes %j", (...[was, now, shape, steps]) => {
  const { transform } = done(docFrom(was), { op: "replace", target: { find: was }, content: { text: now } });

  expect(shapes(transform.doc)).toStrictEqual([shape]);
  expect(transform.steps).toHaveLength(steps);
});

test("[PROSE-18] letters that are only added leave the others alone", () => {
  expect(done(docFrom("abc"), rewordedTo("abc", "abcd")).transform.steps.map((step): unknown => step.toJSON())).toMatchObject([{ from: 4, to: 4 }]);
});

test("[PROSE-18] a letter of two halves is replaced whole", () => {
  const { transform } = done(docFrom("a😀b"), { op: "replace", target: { find: "a😀b" }, content: { text: "a😁b" } });

  expect(transform.steps.map((step): unknown => step.toJSON())).toMatchObject([{ from: 2, to: 4, slice: { content: [{ text: "😁" }] } }]);
});

test.each<[string, string, string]>([
  ["See [the docs](https://a.io) now", "the docs", "See  the guide:https://a.io  now"],
  ["See **a b** now", "b now", "See  a the:bold  guide"],
  ["**a** b", "a b", "the:bold  guide"],
])("[PROSE-18] in %s the words keep their style", (...[markdown, quote, shape]) => {
  expect(shapes(done(docFrom(markdown), { op: "replace", target: { find: quote }, content: { text: "the guide" } }).doc)).toStrictEqual([shape]);
});

test("[PROSE-18] Markdown in the place of words goes in line, with the spaces around it", () => {
  const { doc, notices } = done(plan(), { op: "replace", target: { find: "on Friday if" }, content: { markdown: " *soon*, if\t" } });

  expect(shapes(doc)[1]).toBe("We ship   soon:italic , if\t the checks pass.");
  expect(notices).toStrictEqual(["This dropped bold. `text` keeps the style of words it changes."]);
});

test("[PROSE-15] Markdown in the place of all the words of a block can make it another block", () => {
  expect(left({ op: "replace", target: { find: "Tiny" }, content: { markdown: "# Big\n\n- list" } })).toStrictEqual(planWith(8, 1, "# Big", "- list"));
  expect(left({ op: "replace", target: { find: "Ask Ana" }, content: { markdown: "- Ask Bo\n  - and Cy" } })).toStrictEqual(planWith(3, 1, "  - Ask Bo", "    - and Cy"));
  expect(idsIn(done(plan(), { op: "replace", target: { find: "Tiny" }, content: { markdown: "# Big" } }).doc)).toStrictEqual(idsIn(plan()));
});

test.each(["iny", "Tin", "in"])("[PROSE-15] Markdown that is blocks does not go within a block, as for %s", (quote) => {
  expect(refused(plan(), { op: "replace", target: { find: quote, within: "a8" }, content: { markdown: "# Big" } })).toStrictEqual({
    error: "InvalidParams",
    code: "not_inline",
    opIndex: 0,
    message: 'ops[0]: These are some of the words of block a8, and the Markdown is more than words. To add it after the block, insert it with side "after". To replace the block, send blocks: ["a8"].',
  });
});

test("[PROSE-18] Markdown of nothing deletes words", () => {
  expect(left({ op: "replace", target: { find: "Tiny" }, content: { markdown: "" } })).toStrictEqual(planWith(8, 1, ""));
});

test("[PROSE-15] a block is replaced with what it holds, and the new one has its id", () => {
  const { doc, text } = done(plan(), { op: "replace", target: { blocks: ["a2"] }, content: { markdown: "- New\n- Newer" }, ifHash: hash(2, 3) });

  expect(shapes(doc)).toStrictEqual(planWith(2, 2, "- New", "- Newer"));
  expect(idsIn(doc)).toStrictEqual(idsIn(plan()));
  expect(bare(text)).toBe("@a2 - New\n@a3 - Newer");
});

test("[PROSE-15] blocks that stay the same keep their ids, and others take those between them", () => {
  const doc = docFrom("- a\n- b\n- c\n- d\n- e");
  const ids = (markdown: string): string[] => idsIn(done(doc, { op: "replace", target: { blocks: ["a0", "a1", "a2", "a3", "a4"] }, content: { markdown }, force: true }).doc);

  expect(ids("- a\n- B\n- c\n- d\n- e")).toStrictEqual(["a0", "a1", "a2", "a3", "a4"]);
  expect(ids("- a\n- b\n- new\n- c\n- d\n- e")).toStrictEqual(["a0", "a1", matching(/^\w{5}$/u), "a2", "a3", "a4"]);
  expect(ids("- a\n- c\n- d\n- e")).toStrictEqual(["a0", "a2", "a3", "a4"]);
  expect(ids("- a\n- d\n- E")).toStrictEqual(["a0", "a3", "a4"]);
  expect(ids("- x\n- a\n- B\n- y\n- c\n- d\n- e")).toStrictEqual([expect.stringMatching(/^\w{5}$/u), "a0", "a1", expect.stringMatching(/^\w{5}$/u), "a2", "a3", "a4"]);
  expect(idsIn(done(doc, { op: "replace", target: { root: true }, content: { markdown: "- b\n- c" }, force: true }).doc)).toStrictEqual(["a1", "a2"]);
});

test("[PROSE-15] a deeper block is replaced at its depth", () => {
  expect(left({ op: "replace", target: { blocks: ["a3"] }, content: { markdown: "# x\n\n- y\n  - z" }, force: true })).toStrictEqual(planWith(3, 1, "  # x", "  - y", "    - z"));
});

test("[PROSE-18] an item that is replaced by words only stays an item", () => {
  expect(left({ op: "replace", target: { blocks: ["a3"] }, content: { markdown: "Ask *Bo*" }, force: true })).toStrictEqual(planWith(3, 1, "  - Ask  Bo:italic"));
  expect(left({ op: "replace", target: { blocks: ["a4"] }, content: { markdown: "x" }, force: true })).toStrictEqual(planWith(4, 1, "- [ ] x"));
  expect(left({ op: "replace", target: { blocks: ["a3"] }, content: { markdown: "x\n\ny" }, force: true })).toStrictEqual(planWith(3, 1, "  x", "  y"));
  expect(left({ op: "replace", target: { blocks: ["a5"] }, content: { markdown: "x" }, force: true })).toStrictEqual(planWith(5, 1, "x"));
  expect(left({ op: "replace", target: { blocks: ["a2", "a4"] }, content: { markdown: "x" }, force: true })).toStrictEqual(planWith(2, 3, "x"));
});

test("[PROSE-15] text in the place of a block keeps the block, what it is and what it holds", () => {
  expect(left(blockTo("a0", { text: "Plan" }))).toStrictEqual(planWith(0, 1, "# Plan"));
  expect(left(blockTo("a1", { text: "We ship on Monday." }))).toStrictEqual(planWith(1, 1, "We ship on  Monday:bold ."));
  expect(left(blockTo("a2", { text: "Book" }))).toStrictEqual(planWith(2, 1, "- Book"));
  expect(left(blockTo("a10", { text: "let a;\nlet b;" }))).toStrictEqual(planWith(10, 1, "```ts let a;|let b;"));
});

test("[PROSE-15] text in the place of several blocks, or of one that has none, is paragraphs", () => {
  expect(left({ op: "replace", target: { blocks: ["a6"] }, content: { text: "x" } })).toStrictEqual(planWith(6, 1, "x"));
  expect(left({ op: "replace", target: { blocks: ["a7", "a8"] }, content: { text: "x\n\ny" }, force: true })).toStrictEqual(planWith(7, 2, "x", "y"));
});

test("[PROSE-11] blocks that do not follow each other are not replaced by one thing", () => {
  expect(refused(plan(), { op: "replace", target: { blocks: ["a0", "a8"] }, content: { markdown: "x" }, force: true })).toStrictEqual({
    error: "InvalidParams",
    code: "blocks_apart",
    opIndex: 0,
    message: "ops[0]: These blocks do not follow each other. Replace each with an op of its own.",
  });
});

test.each([
  ["a thread", schema.marks.comment.create({ thread: "t1" })],
  ["a suggestion to write", schema.marks.ins.create({ s: "sugg1", by: "agent" })],
  ["a suggestion to delete", schema.marks.del.create({ s: "sugg1", by: "agent" })],
])("[PROSE-8] %s that a replacement leaves is no style it drops", (...[, mark]) => {
  const doc = schema.node("doc", null, [schema.node("textblock", { id: "a0" }, [schema.text("one two", [mark]), schema.text(" three")])]);

  expect(done(doc, { op: "replace", target: { find: "two three" }, content: { markdown: "2" } }).notices).toStrictEqual([]);
});

test("[PROSE-8] styles that a replacement drops are named", () => {
  const doc = docFrom("**a** *b* [c](https://c.io) [d](https://d.io) `e`\n\n*f*");
  const notices = (...ops: DocOp[]): string[] => done(doc, ...ops).notices;

  expect(notices(blockTo("a0", { markdown: "**x** [c](https://c.io)" }))).toStrictEqual(["This dropped italic, the link to https://d.io, code. `text` keeps the style of words it changes."]);
  expect(notices(blockTo("a0", { markdown: "**a** *b* [c](https://c.io) [d](https://d.io) `e`!" }))).toStrictEqual([]);
  expect(notices({ op: "replace", target: { find: "a" }, content: { text: "x" } })).toStrictEqual([]);
  expect(notices({ op: "replace", target: { find: "a" }, content: { markdown: "x" } })).toStrictEqual([expect.stringContaining("dropped bold.")]);
  expect(notices({ op: "replace", target: { find: "a" }, content: { markdown: "x" } }, { op: "replace", target: { find: "b" }, content: { markdown: "**y**" } })).toStrictEqual([
    expect.stringContaining("dropped bold."),
    expect.stringContaining("dropped italic."),
  ]);
  expect(notices({ op: "delete", target: { blocks: ["a0"] }, force: true })).toStrictEqual([]);
});

/** The second of some blocks, after other Markdown took its place. */
const secondAfter = (was: string, markdown: string): unknown =>
  done(docFrom(was), { op: "replace", target: { blocks: ["a1"] }, content: { markdown }, force: true }).doc.child(1).attrs;

test.each<[string, string, string, number | null]>([
  ["an item that goes on with a list still does", "1. a\n2. b", "7. x", null],
  ["an item that begins a list begins it where it now says", "a\n\n3. b", "7. x", 7],
  ["an item in the place of a paragraph begins where it says", "a\n\nb", "7. x", 7],
])("[PROSE-18] %s", (_what, ...[was, markdown, start]) => {
  expect(secondAfter(was, markdown)).toMatchObject({ id: "a1", start });
});
