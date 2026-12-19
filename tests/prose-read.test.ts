import { hashOf, KINDS, printMarkdown, read, schema } from "@agentpages/prose";
import * as fc from "fast-check";
import type { Node } from "prosemirror-model";
import { expect, test } from "vitest";
import { anyDoc, containing, docFrom, done, NAMES, textOf } from "./support/prose.ts";

const plan = (): Node => docFrom(`# Launch plan

We ship on **Friday** if the checks pass, and we tell everyone about it on Monday morning.

- Book the room
    - Ask Ana
- [x] Send *invites*

3. Third

## Risks

::pending[Risks: what could slip]

> Quoted
>
> - held

---

### Small

\`\`\`ts
const a = 1;

const b = 2;
\`\`\`

## Last`);

/** Without its hashes, which must be eight digits. */
const bare = (text: string): string => text.replaceAll(/^(nth \d+ )?@(\w+) [0-9a-f]{8}(?= |$)/gmu, "$1@$2");

const hash = (...at: number[]): string => hashOf(at.map((one) => plan().child(one)));

test("[DOC-80] [PROSE-7] the outline has a short line for each block", () => {
  expect(bare(textOf(plan(), { kind: "outline" }))).toBe(
    [
      "@root",
      "@a0 # Launch plan",
      "@a1 We ship on Friday if the checks pass, and we tel…",
      "@a2 - Book the room",
      "@a3   - Ask Ana",
      "@a4 - [x] Send invites",
      "@a5 3. Third",
      "@a6 ## Risks",
      "@a7 ::pending[Risks: what could slip]",
      "@a8 > Quoted",
      "@a9   - held",
      "@a10 ---",
      "@a11 ### Small",
      "@a12 ```ts const a = 1; const b = 2;",
      "@a13 ## Last",
    ].join("\n"),
  );
});

test("[PROSE-7] a document that ends with an empty paragraph is read to the line before it", () => {
  const doc = schema.node("doc", null, [schema.nodes.textblock.create({ id: "e0" })]);

  expect(bare(textOf(doc, { kind: "document" }))).toBe("@root\n@e0");
});

test("[PROSE-7] a document is read in full, as Markdown with a line before each block", () => {
  expect(bare(textOf(plan(), { kind: "document" }))).toBe(`@root
@a0
# Launch plan
@a1
We ship on **Friday** if the checks pass, and we tell everyone about it on Monday morning.
@a2
- Book the room
@a3
  - Ask Ana
@a4
- [x] Send *invites*
@a5
3. Third
@a6
## Risks
@a7
::pending[Risks: what could slip]
@a8
> Quoted
@a9
  - held
@a10
---
@a11
### Small
@a12
\`\`\`ts
const a = 1;

const b = 2;
\`\`\`
@a13
## Last`);
});

test("[PROSE-7] the hash of a block is of what it holds too, and that of the root of everything", () => {
  const lines = textOf(plan(), { kind: "outline" }).split("\n");

  expect(lines[0]).toBe(`@root ${hashOf(plan().children)}`);
  expect(lines[1]).toBe(`@a0 ${hash(0)} # Launch plan`);
  expect(lines[3]).toBe(`@a2 ${hash(2, 3)} - Book the room`);
  expect(lines[4]).toBe(`@a3 ${hash(3)}   - Ask Ana`);
  expect(lines[9]).toBe(`@a8 ${hash(8, 9)} > Quoted`);
});

test.each<[string, string[]]>([
  ["a1", ["a1"]],
  ["a2", ["a2", "a3"]],
  ["a3", ["a3"]],
  ["a8", ["a8", "a9"]],
  ["a6", ["a6", "a7", "a8", "a9", "a10", "a11", "a12"]],
  ["a11", ["a11", "a12"]],
  ["a13", ["a13"]],
  ["a0", ["a0", "a1", "a2", "a3", "a4", "a5", "a6", "a7", "a8", "a9", "a10", "a11", "a12", "a13"]],
  ["@a1", ["a1"]],
  [`@a1 ${"0".repeat(8)}`, ["a1"]],
  ["  a1 ", ["a1"]],
])("[DOC-81] [PROSE-7] block %s is read with what it holds, or its section", (id, shown) => {
  const text = textOf(plan(), { kind: "block", id });

  expect([...text.matchAll(/^@(\w+)/gmu)].map((match) => match[1])).toStrictEqual(shown);
});

test("[PROSE-2] the section of a heading in an item ends with the item", () => {
  const doc = docFrom("- a\n\n  # b\n\n  c\n- d");

  expect(bare(textOf(doc, { kind: "block", id: "a1" }))).toBe("@a1\n  # b\n@a2\n  c");
});

test("[PROSE-7] a block that is not there is refused", () => {
  expect(read(plan(), { view: { kind: "block", id: "@gone 12" }, names: NAMES })).toStrictEqual({
    refusal: {
      error: "Conflict",
      code: "block_gone",
      message: `There is no block gone now. There are: ${plan().children.map((_, at) => `a${at}`).join(", ")}. current has how each block starts.`,
      current: textOf(plan(), { kind: "outline" }).replace(/^@root .*\n/u, ""),
    },
  });
  expect(read(plan(), { view: { kind: "block", id: "@ " }, names: NAMES })).toMatchObject({ refusal: { message: containing("no block @ now.") } });
});

test("[PROSE-2] a search finds words whatever their style, and says which is which", () => {
  const found = (text: string): string => bare(textOf(plan(), { kind: "search", text }));

  expect(found("friday if")).toBe("nth 1 @a1 We ship on Friday if the checks pass, and we…");
  expect(found("THE")).toBe("nth 1 @a1 We ship on Friday if the checks pass, and we tel…\nnth 2 @a2 Book the room");
  expect(found("everyone")).toBe("nth 1 @a1 …hecks pass, and we tell everyone about it on Monday morn…");
  expect(found("morning.")).toBe("nth 1 @a1 …yone about it on Monday morning.");
  expect(textOf(plan(), { kind: "search", text: "nowhere" })).toBe("Not found.");
  expect(textOf(plan(), { kind: "search", text: " " })).toBe("Not found.");
});

const lines = (count: number): string[] => textOf(docFrom("a ".repeat(count)), { kind: "search", text: "a" }).split("\n");

test("[PROSE-2] a search shows twenty places at most", () => {
  expect(lines(20)).toHaveLength(20);
  expect(lines(22)).toHaveLength(21);
  expect(lines(22).at(-1)).toBe("… and 2 more");
});

const deep = (kind: string, depth: number): Node => schema.nodes.textblock.create({ kind, depth, id: `${kind}${String(depth)}` }, schema.text("x"));

test("[PROSE-2] a search shows no dots where nothing is left out", () => {
  expect(textOf(docFrom(`${"a".repeat(24)}x${"b".repeat(24)}`), { kind: "search", text: "x" })).not.toContain("…");
});

test("[PROSE-7] the items of a numbered list have their numbers, in a line and in full, and an item that is replaced keeps its own", () => {
  const doc = docFrom("1. one\n2. two\n    - in two\n    1. first\n    2. second\n3. three\n\ntext\n\n7. seven\n8. eight");
  const outline = (of: Node): string[] => bare(textOf(of, { kind: "outline" })).split("\n").slice(1).map((line) => line.replace(/^@\w+ /u, ""));
  const full = bare(textOf(doc, { kind: "document" })).split("\n").filter((line) => !line.startsWith("@"));
  const id = String(doc.child(5).attrs.id);
  const again = done(doc, { op: "replace", target: { blocks: [id] }, content: { markdown: "3. other" }, force: true }, { op: "delete", target: { blocks: [String(doc.child(0).attrs.id)] }, force: true }).doc;

  expect(outline(doc)).toStrictEqual(["1. one", "2. two", "  - in two", "  1. first", "  2. second", "3. three", "text", "7. seven", "8. eight"]);
  expect(full).toStrictEqual(outline(doc));
  expect(outline(again)).toStrictEqual(["1. two", "  - in two", "  1. first", "  2. second", "2. other", "text", "7. seven", "8. eight"]);
});

test("[PROSE-2] a jump in depth is shown as it is", () => {
  const doc = schema.node("doc", null, [deep("bullet", 3), deep("check", 1), deep("paragraph", 2), deep("code", 1)]);

  expect(bare(textOf(doc, { kind: "document" }))).toBe("@root\n@bullet3\n      - x\n@check1\n  - [ ] x\n@paragraph2\n    x\n@code1\n  ```\n  x\n  ```");
  expect(bare(textOf(doc, { kind: "outline" }))).toBe("@root\n@bullet3       - x\n@check1   - [ ] x\n@paragraph2     x\n@code1   ``` x");
});

test("[PROSE-7] an empty document reads as its hash and how to write in it, and an empty paragraph as its line", () => {
  expect(bare(textOf(schema.node("doc"), { kind: "document" }))).toBe('@root\nThe document has no text yet. Insert some at { "root": true }.');
  expect(bare(textOf(schema.node("doc"), { kind: "outline" }))).toBe('@root\nThe document has no text yet. Insert some at { "root": true }.');
  expect(textOf(schema.node("doc"), { kind: "search", text: "a" })).toBe("Not found.");
  expect(bare(textOf(schema.node("doc", null, [schema.nodes.textblock.create({ id: "e" })]), { kind: "document" }))).toBe("@root\n@e");

  const doc = schema.node("doc", null, ["e", "f"].map((id) => schema.nodes.textblock.create({ id })));

  expect(bare(textOf(doc, { kind: "document" }))).toBe("@root\n@e\n@f");
  expect(textOf(doc, { kind: "outline" })).toMatch(/^@e \w{8}\n@f \w{8}$/mu);
});

test("[PROSE-7] any document has an outline of a line a block, none longer than a hundred letters", () => {
  fc.assert(
    fc.property(anyDoc, (doc) => {
      const outline = textOf(doc, { kind: "outline" }).split("\n");

      expect(outline).toHaveLength(Math.max(doc.childCount, 1) + 1);
      expect(outline.every(({ length }) => length < 100)).toBe(true);
    }),
  );
});

const line = (text: string): string => bare(textOf(docFrom(text), { kind: "outline" })).split("\n").slice(1).join();

test("[PROSE-2] a line is cut after 48 letters, and between two of them", () => {
  expect(line("a".repeat(48))).toBe(`@a0 ${"a".repeat(48)}`);
  expect(line("a".repeat(49))).toBe(`@a0 ${"a".repeat(48)}…`);
  expect(line(`${"a".repeat(47)}😀b`)).toBe(`@a0 ${"a".repeat(47)}😀…`);
  expect(line(`${"a".repeat(47)} bc`)).toBe(`@a0 ${"a".repeat(47)}…`);
  expect(line(`::pending[${"p".repeat(60)}]`)).toBe(`@a0 ::pending[${"p".repeat(48)}…]`);
});

test("[PROSE-16] one block is written as it is written among others", () => {
  const blank = schema.nodes.textblock.create();
  const plain = fc.stringMatching(/^[a-z][a-z ,.]{0,8}[a-z]$/u);
  const marked = fc.tuple(plain, fc.constantFrom<string[]>([], ["bold"], ["italic"], ["strike"], ["code"], ["bold", "italic"])).map(([text, marks]) => schema.text(text, marks.map((name) => schema.mark(name))));
  const linked = plain.map((text) => schema.text(text, [schema.mark("link", { href: "https://a.io/x" })]));
  const block = fc.record({
    attrs: fc.record({ kind: fc.constantFrom(...KINDS), level: fc.integer({ min: 1, max: 6 }), checked: fc.boolean(), start: fc.option(fc.nat({ max: 99 })) }),
    words: fc.array(fc.oneof(marked, linked, plain.map((text) => schema.text(` ${text} `))), { maxLength: 4 }),
  });
  fc.assert(
    fc.property(fc.oneof(block.map(({ attrs, words }) => schema.nodes.textblock.create(attrs, words)), anyDoc.filter((doc) => doc.childCount > 0).map((doc) => doc.child(0))), (node) => {
      expect(printMarkdown([node])).toBe(printMarkdown([node, blank]));
    }),
    { numRuns: 2000 },
  );
});

const item = (id: string, depth: number): Node => schema.nodes.textblock.create({ id, depth, kind: "ordered" }, schema.text(id));

test("[PROSE-2] an item is numbered within the item that holds it", () => {
  const doc = schema.node("doc", null, [item("a", 0), item("b", 1), item("c", 0), item("d", 1)]);

  expect(bare(textOf(doc, { kind: "outline" })).split("\n").slice(1)).toStrictEqual(["@a 1. a", "@b   1. b", "@c 2. c", "@d   1. d"]);
});

test("[PROSE-2] a block that an empty document has not is refused, and no words are found in it", () => {
  const empty = schema.node("doc");

  expect(textOf(empty, { kind: "block", id: "a" })).toContain("a");
  expect(textOf(empty, { kind: "search", text: "a" })).toBe("Not found.");
});

/** Some words, each with the names of its marks. */
const worded = (...words: [string, ...string[]][]): Node =>
  schema.nodes.textblock.create(null, words.map(([text, ...marks]) => schema.text(text, marks.map((name) => schema.mark(name)))));

const linked = (href: string): Node => schema.nodes.textblock.create(null, [schema.text("a "), schema.text("b", [schema.mark("link", { href })])]);

test.each([
  ["a sign before styled words", () => worded(["a "], ["*b", "bold"])],
  ["a sign after styled words", () => worded(["a "], ["b*", "bold"], [" c"])],
  ["a sign within styled words", () => worded(["a "], ["b*c", "italic"], [" d"])],
  ["words with two styles", () => worded(["a "], ["b", "bold", "italic"], [" c"])],
  ["two styles side by side", () => worded(["a"], ["b", "bold"], ["c", "italic"], ["d"])],
  ["three styles side by side", () => worded(["a "], ["b", "italic"], ["c", "bold"], ["d", "italic"])],
  ["an address that ends in a bracket", () => linked("https://a.io/b)")],
  ["an address with another in it", () => linked("mailto:a@b.io?x=https://a.io")],
])("[PROSE-16] %s is written as it is written among others", (_name, made) => {
  const node = made();

  expect(printMarkdown([node])).toBe(printMarkdown([node, schema.nodes.textblock.create()]));
});

const LONG = "long words ".repeat(4000).trimEnd();

test.each([
  { name: "suggested", mark: schema.mark("ins", { s: "aaaaa", by: "v-ann", name: "Ann" }), markdown: `<ins s="aaaaa" by="Ann">${LONG}</ins>` },
  { name: "bold", mark: schema.mark("bold"), markdown: `**${LONG}**` },
])("[PROSE-16] [PROSE-39] a block of 44,000 letters that are $name is read whole", ({ mark, markdown }) => {
  const doc = schema.node("doc", null, schema.node("textblock", { id: "long1" }, schema.text(LONG, [mark])));

  expect(textOf(doc, { kind: "block", id: "long1" })).toContain(`\n${markdown}`);
});

test("[PROSE-39] the name of an author with quotes in it is read inside the quotes of `by`", () => {
  const doc = schema.node("doc", null, schema.node("textblock", { id: "q1" }, schema.text("hi", [schema.mark("del", { s: "aaaaa", by: "v-ann", name: 'Ann "A" Lee' })])));

  expect(textOf(doc, { kind: "block", id: "q1" })).toContain(`<del s="aaaaa" by="Ann 'A' Lee">hi</del>`);
});
