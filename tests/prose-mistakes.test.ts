import { schema } from "@agentpages/prose";
import type { DocOp, DocTarget } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { expect, test } from "vitest";
import { containing, docFrom, done, matching, refused, shapeOf } from "./support/prose.ts";

const plan = (): Node => docFrom(`# Launch plan

The launch plan is **short**: we say “go” – and it’s [live](https://a.io)…

- Book the room
    - Ask Ana
- [ ] Send invites
- Send a  reminder

## Risks

::pending[Costs: what we pay]

Risks are low.

> A wise quote

\`\`\`ts
const launch = "now"; // plan
\`\`\``);

const shapes = (...ops: DocOp[]): string[] => done(plan(), ...ops).doc.children.map(shapeOf);

const before = (): string[] => plan().children.map(shapeOf);

const planWith = (...[at, gone, ...come]: [number, number, ...string[]]): string[] => before().toSpliced(at, gone, ...come);

const replace = (find: string, text: string): DocOp => ({ op: "replace", target: { find }, content: { text } });

const rewrite = (find: string, markdown: string): DocOp => ({ op: "replace", target: { find }, content: { markdown } });

const insert = (at: DocTarget, markdown: string): DocOp => ({ op: "insert", at, side: "after", content: { markdown } });

test.each<[string, string]>([
  ["Markdown marks", "**short**"],
  ["another case", "SHORT"],
  ["spaces around it", "  short\n"],
  ["Markdown of another sort", "__short__"],
])("[PROSE-6] a quote with %s is found", (_, quote) => {
  expect(shapes(replace(quote, "long"))).toStrictEqual(planWith(1, 1, "The launch plan is  long:bold : we say “go” – and it’s  live:https://a.io …"));
});

test.each<[string, string]>([
  ["straight quotation marks", `we say "go"`],
  ["a hyphen for a dash", "go” - and"],
  ["a longer dash", "go” — and"],
  ["the wrong curly apostrophe", "it‘s"],
  ["a straight apostrophe", "it's"],
  ["dots for an ellipsis", "live..."],
  ["a style in the middle of it", "is short: we"],
  ["Markdown in the middle of it", "is **short**: we say"],
  ["a link in it", "it’s [live](https://a.io)"],
  ["a link and other marks in it", "**short**: we say \"go\" - and it's [live](https://a.io)..."],
  ["one space for two", "send a reminder"],
  ["two spaces for one", "Book  the   room"],
  ["a line break for a space", "Book the\nroom"],
  ["the mark of its list", "- Book the room"],
  ["the other mark of its list", "* Book the room"],
  ["its box", "- [ ] Send invites"],
  ["another box", "- [x] Send invites"],
  ["the mark of its quote", "> A wise quote"],
  ["its escapes", String.raw`Book the room\.`.slice(0, -2)],
  ["the marks of its heading", "## Risks"],
  ["other marks of a heading", "### risks"],
])("[PROSE-6] a quote with %s is found", (_, quote) => {
  expect(done(plan(), { op: "delete", target: { find: quote }, force: true }).text).not.toBe("");
});

test("[PROSE-6] a quote in curly marks finds straight ones", () => {
  expect(done(plan(), replace("= “now”", '= "then"')).doc.child(10).textContent).toBe('const launch = "then"; // plan');
});

test("[PROSE-6] letters that fold into more than one are found whole", () => {
  const doc = docFrom("a… İb ﬁ 😀c d");
  const without = (find: string): string => done(doc, { op: "delete", target: { find } }).doc.textContent;

  expect(without("...")).toBe("a İb ﬁ 😀c d");
  expect(without("i̇b")).toBe("a… ﬁ 😀c d");
  expect(without("C D")).toBe("a… İb ﬁ 😀");
});

test("[PROSE-6] a heading is told from the same words in a paragraph by its marks", () => {
  expect(refused(plan(), replace("LAUNCH PLAN", "x"))).toMatchObject({ code: "find_repeats" });
  expect(shapes(replace("# Launch plan", "# Big plan"))).toStrictEqual(planWith(0, 1, "# Big plan"));
  expect(shapes(replace("Launch plan", "Big plan"))).toStrictEqual(planWith(0, 1, "# Big plan"));
});

test("[PROSE-6] whole words win from the same letters in other words, which are found where there are no others", () => {
  const doc = docFrom("Then the theory, and The others");
  const found = (find: string): unknown => done(doc, { op: "replace", target: { find }, content: { text: "X" } }).doc.children.map(shapeOf);

  expect(found("the")).toStrictEqual(["Then X theory, and The others"]);
  expect(found("then")).toStrictEqual(["X the theory, and The others"]);
  expect(found("eor")).toStrictEqual(["Then the thXy, and The others"]);
  expect(found("THE OTHERS")).toStrictEqual(["Then the theory, and X"]);
  expect(found("y, a")).toStrictEqual(["Then the theorXnd The others"]);
  expect(refused(doc, { op: "delete", target: { find: "he" } }).message).toContain("is there 5 times");
});

test("[PROSE-6] the exact words win from words in another case", () => {
  expect(refused(plan(), replace("risks", "x")).code).toBe("find_repeats");
  expect(refused(plan(), replace("Risks", "x")).code).toBe("find_repeats");
  expect(shapes(replace("launch plan is", "plan is"))[1]).toMatch(/^The plan is/u);
});

test("[PROSE-11] words that are there more than once are refused, with each place and its number", () => {
  const refusal = refused(plan(), replace("plan", "x"));

  expect(refusal).toMatchObject({ error: "InvalidParams", code: "find_repeats", message: 'ops[0]: "plan" is there 3 times. current numbers them: send nth, 1 to 3, "all": true for every place, or a longer quote.' });
  expect(String(refusal.current).replaceAll(/ [0-9a-f]{8} /gu, " ")).toBe(
    "nth 1 @a0 Launch plan\nnth 2 @a1 The launch plan is short: we say “go” –…\nnth 3 @a10 …onst launch = \"now\"; // plan",
  );
  expect(refused(plan(), { op: "delete", target: { find: "plan", nth: 4 } }).code).toBe("find_repeats");
  expect(refused(plan(), { op: "delete", target: { find: "plan", nth: 0 } }).code).toBe("find_repeats");
  expect(refused(docFrom("a ".repeat(9)), replace("a", "b")).current?.split("\n")).toHaveLength(6);
});

test.each<[string, DocOp]>([
  ["a cat, a cat ran", { op: "split", target: { find: "cat", all: true } }],
  ["a cat cat", { op: "delete", target: { find: "cat", all: true } }],
])("[PROSE-6] [PROSE-11] places too close together to change at once are refused, with how to go on: %s", (markdown, op) => {
  expect(refused(docFrom(markdown), op)).toMatchObject({
    code: "overlap",
    message: "ops[0]: These places are too close together to change at once. Change one with nth, then send the rest.",
  });
});

const remove = (target: DocTarget): string[] => shapes({ op: "delete", target, force: true });

test("[PROSE-6] a number or a block says which of the words are meant", () => {
  expect(remove({ find: "plan", nth: 1 })).toStrictEqual(planWith(0, 1, "# Launch"));
  expect(remove({ find: "plan", nth: 3 })).toStrictEqual(planWith(10, 1, '```ts const launch = "now"; //'));
  expect(remove({ find: "plan", within: "a1" })).toStrictEqual(planWith(1, 1, String(before()[1]).replace(" plan", "")));
  expect(remove({ find: "plan", within: "@a6", nth: 1 })).toStrictEqual(planWith(10, 1, '```ts const launch = "now"; //'));
  expect(remove({ find: "Ask Ana", within: "a2" })).toStrictEqual(planWith(3, 1));
  expect(refused(plan(), { op: "delete", target: { find: "Ask Ana", within: "a4" } }).code).toBe("find_none");
  expect(refused(plan(), { op: "delete", target: { find: "Ask Ana", within: "gone" } }).code).toBe("block_gone");
});

const OUTLINE = /^@a0 [0-9a-f]{8} # Launch plan\n@a1 [0-9a-f]{8} The launch plan is/u;

test("[PROSE-11] words that are not there are refused, with the text that is most like them", () => {
  expect(refused(plan(), replace("The launch plan was short", "x"))).toMatchObject({
    error: "Conflict",
    code: "find_none",
    message: 'ops[0]: "The launch plan was short" is not there. current has what is closest: quote that as it is.',
    current: matching(/^@a1 [0-9a-f]{8}\nThe launch plan is \*\*short\*\*: we say “go” – and it’s \[live\]\(https:\/\/a\.io\)…$/u),
  });
  expect(refused(plan(), replace("nothing like anything", "x"))).toStrictEqual({
    error: "Conflict",
    code: "find_none",
    opIndex: 0,
    message: 'ops[0]: "nothing like anything" is not there. current has how each block starts: read the one you mean, and quote it as it is.',
    current: matching(OUTLINE),
  });
  expect(refused(plan(), replace("Send no invites, no reminder", "x")).current?.split("\n")).toHaveLength(4);
  expect(refused(plan(), replace("Risks high up", "x")).current).toMatch(OUTLINE);
  expect(refused(plan(), replace("Risks high", "x")).current).toMatch(/^@a6 .*\n## Risks\n@a8 .*\nRisks are low\.$/u);
  expect(refused(docFrom("a b\n\na c\n\na d"), replace("A.Z", "x")).current?.split("\n")).toHaveLength(4);
  expect(refused(plan(), replace("?!", "x")).current).toMatch(OUTLINE);
  expect(refused(schema.node("doc"), replace("a", "x")).current).toBe('The document has no text yet. Insert some at { "root": true }.');
  expect(refused(plan(), replace("x".repeat(80), "x")).message).toBe(`ops[0]: "${"x".repeat(60)}…" is not there. current has how each block starts: read the one you mean, and quote it as it is.`);
});

test.each(["", " \n", "****", "[](#a)".slice(0, 4)])("[PROSE-11] a quote of nothing, %j, is refused", (quote) => {
  expect(refused(plan(), replace(quote, "x"))).toMatchObject({ code: "find_none", message: containing("is not there. current has how each block starts") });
});

test("[PROSE-11] words that run across blocks are refused, with the blocks", () => {
  expect(refused(plan(), replace("Book the room Ask Ana", "x"))).toMatchObject({
    error: "Conflict",
    code: "find_none",
    message: 'ops[0]: Those words run across blocks. Quote words of one block, or send blocks: ["a2","a3"].',
    current: matching(/^@a2 .*\n- Book the room\n@a3 .*\n {2}- Ask Ana$/u),
  });
  expect(refused(plan(), replace("Ask Ana Send invites", "x")).message).toContain('["a3","a4"]');
  expect(refused(plan(), replace("the room\n\n- Ask", "x")).message).toContain('["a2","a3"]');
  expect(refused(plan(), replace("room\n  - Ask Ana\n- [ ] Send invites\n- Send", "x")).message).toContain('["a2","a3","a4","a5"]');
  expect(refused(plan(), replace("Risks\n\nRisks are", "x")).message).toContain('["a6","a8"]');
});

test("[PROSE-11] the words of a plan are refused, with its block", () => {
  const message = 'ops[0]: Those words are the plan of pending block a7. Replace it with blocks: ["a7"], which needs no guard.';

  expect(refused(plan(), replace("costs: what", "x"))).toStrictEqual({ error: "Conflict", code: "find_none", opIndex: 0, message });
  expect(refused(plan(), replace("define", "x")).message).toContain("is not there");
  expect(refused(plan(), rewrite("::pending[Costs: what we pay]", "x")).message).toBe(message);
});

test("[PROSE-11] a block that is gone is refused", () => {
  const hash = String(refused(plan(), { op: "delete", target: { blocks: ["a0"] } }).current).slice(4, 12);
  const gone = { error: "Conflict", code: "block_gone", message: matching(/^ops\[0\]: There is no block (k3f9a|null) now\./u) };

  expect(refused(plan(), insert({ blocks: ["k3f9a"] }, "x"))).toMatchObject(gone);
  expect(refused(plan(), { op: "delete", target: { blocks: ["a0", "k3f9a"] }, force: true })).toMatchObject(gone);
  expect(refused(schema.node("doc", null, [schema.nodes.divider.create()]), insert({ blocks: ["x"] }, "x")).code).toBe("block_gone");
  expect(refused(plan(), { op: "delete", target: { blocks: [hash] }, force: true }).message).toContain(`That is the hash of block a0: send its id.`);
});

test.each(["a8", "@a8", "@a8 1f2e3d4c", " a8 "])("[PROSE-6] a block is found by %j", (id) => {
  expect(shapes({ op: "delete", target: { blocks: [id] }, force: true })).toStrictEqual(planWith(8, 1));
});

test("[PROSE-6] a task is ticked by quoting it", () => {
  const ticked = planWith(4, 1, "- [x] Send invites");

  expect(shapes(rewrite("- [ ] Send invites", "- [x] Send invites"))).toStrictEqual(ticked);
  expect(shapes(rewrite("Send invites", "- [x] Send invites"))).toStrictEqual(ticked);
  expect(shapes(replace("- [ ] Send invites", "- [x] Send invites"))).toStrictEqual(ticked);
});

test("[PROSE-6] an item is added by quoting the one before it, whatever its mark", () => {
  expect(shapes(insert({ find: "Book the room" }, "* Pay"))).toStrictEqual(planWith(4, 0, "- Pay"));
  expect(shapes(insert({ find: "Ask Ana" }, "- Ask Bo\n  - and Cy"))).toStrictEqual(planWith(4, 0, "  - Ask Bo", "    - and Cy"));
  expect(shapes(insert({ find: "Send invites" }, "- [ ] Pay"))).toStrictEqual(planWith(5, 0, "- [ ] Pay"));
});

test("[PROSE-6] one item is changed, and the rest of its list stays", () => {
  expect(shapes(rewrite("Book the room", "- Book *a* room"))).toStrictEqual(planWith(2, 1, "- Book  a:italic  room"));
});

test("[PROSE-6] a paragraph after a heading is not put in the heading", () => {
  expect(shapes(insert({ find: "## Risks" }, "Text"))).toStrictEqual(planWith(7, 0, "Text"));
});

test("[PROSE-6] a quote that is only in another case is not replaced in Markdown", () => {
  expect(shapes(replace(" RISKS are low. ", "*x*"))).toStrictEqual(planWith(8, 1, "*x*"));
  expect(shapes(replace("**short**", "long"))[1]).toMatch(/^The launch plan is {2}long:bold/u);
});

test("[PROSE-6] a quote in Markdown is replaced in Markdown", () => {
  expect(shapes(replace("**short**", "**long**"))[1]).toMatch(/^The launch plan is {2}long:bold/u);
  expect(shapes(replace("## Risks", "# *Big* risks"))).toStrictEqual(planWith(6, 1, "# Big:italic  risks"));
});

test("[PROSE-6] a heading is made a paragraph, and a paragraph a heading", () => {
  expect(shapes({ op: "replace", target: { blocks: ["a6"] }, content: { markdown: "Risks" }, force: true })).toStrictEqual(planWith(6, 1, "Risks"));
  expect(shapes(rewrite("Risks are low.", "## Low risks"))).toStrictEqual(planWith(8, 1, "## Low risks"));
});

test.each(["**x**", "# x", "a\n## x", "- x", "* x", "`xyz`", "[xy](yz)"])("[PROSE-16] text with Markdown in it, %j, is taken as it is, and a notice says so", (text) => {
  const { doc, notices } = done(plan(), replace("Risks are low.", text));

  expect(doc.child(8).textContent).toBe(text);
  expect(notices).toStrictEqual(["`text` is taken as it is, and this one has Markdown in it. Send it as `markdown` to have it read."]);
  expect(done(plan(), { op: "insert", at: { root: true }, side: "end", content: { text } }).notices).toHaveLength(1);
  expect(done(plan(), { op: "insert", at: { find: "low" }, side: "after", content: { text } }).notices).toHaveLength(1);
  expect(done(plan(), { op: "insert", at: { find: "const" }, side: "before", content: { text } }).notices).toStrictEqual([]);
  expect(done(plan(), { op: "insert", at: { find: "low" }, side: "after", content: { text: "x" } }).notices).toStrictEqual([]);
  expect(done(plan(), { op: "replace", target: { blocks: ["a8"] }, content: { text }, force: true }).notices).toHaveLength(1);
});

test.each(["2 ** 3", "a #x", "#x", "a - x", "-x", "it`s", "``", "[x] (y)", "[](y)", "[x]()", "####### x"])("[PROSE-16] text that only looks like Markdown, %j, has no notice", (text) => {
  expect(done(plan(), replace("Risks are low.", text)).notices).toStrictEqual([]);
});

const code = (op: DocOp): string => String(shapes(op)[10]);

test("[PROSE-16] nothing in code is read as Markdown", () => {
  expect(code(replace("// plan", "// **x**"))).toBe('```ts const launch = "now"; // **x**');
  expect(code(rewrite("// plan", "# `x`"))).toBe('```ts const launch = "now"; # `x`');
  expect(code(rewrite('const launch = "now"; // plan', "```ts\nlet a;\nlet b;\n```"))).toBe("```ts let a;|let b;");
  expect(code(rewrite('const launch = "now"; // plan', "```\na\n```\n\n- b"))).toBe("```ts ```|a|```||- b");
  expect(code(rewrite("// plan", ""))).toBe('```ts const launch = "now";');
  expect(code(rewrite("// plan", "```\na\n```\n\n```\nb\n```"))).toContain("```|a|");
  expect(code(replace("```ts\nconst launch = \"now\"; // plan\n```", "let a;"))).toBe("```ts let a;");
  expect(done(plan(), replace("// plan", "// **x**")).notices).toStrictEqual([]);
  expect(code({ op: "replace", target: { blocks: ["a10"] }, content: { markdown: "```js\nlet a;\n```" }, force: true })).toBe("```js let a;");
});

test("[PROSE-16] a fence that is never closed is told", () => {
  expect(done(plan(), insert({ root: true }, "```ts\na\n\n# b")).notices).toStrictEqual([expect.stringMatching(/^A code fence is never closed/u)]);
});

test("[PROSE-16] a link that runs script is text", () => {
  expect(shapes(rewrite("Risks are low.", "[x](javascript:alert)"))).toStrictEqual(planWith(8, 1, "[x](javascript\\:alert)"));
});
