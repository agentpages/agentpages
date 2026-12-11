import { KINDS, parseMarkdown, printMarkdown, schema } from "@agentpages/prose";
import * as fc from "fast-check";
import type { Node } from "prosemirror-model";
import { expect, test } from "vitest";
import { anyDoc, docFrom, matching, shapeOf } from "./support/prose.ts";

const readFrom = (markdown: string): { shape: string[]; notices: string[] } => {
  const { blocks, notices } = parseMarkdown(markdown);
  return { shape: blocks.map(shapeOf), notices };
};

test.each<[string, string, string[]]>([
  ["headings", "# One\n\n###### Six", ["# One", "###### Six"]],
  ["a paragraph over two lines", "one\ntwo", ["one two"]],
  ["line breaks", "one\\\ntwo  \nthree<br>four<BR />five", ["one|two|three|four|five"]],
  ["styles", "**b** *i* ~~s~~ `c` [l](https://a.io)", ["b:bold   i:italic   s:strike   c:code   l:https://a.io"]],
  ["styles in each other", "**b *bi* [bl](#k3f9a)**", ["b :bold bi:bold,italic  :bold bl:#k3f9a,bold"]],
  ["code that is bold", "**`c`**", ["c:bold,code"]],
  ["a bare address", "See https://a.io/b.", ["See  https://a.io/b:https://a.io/b ."]],
  ["a mail address", "<a@b.io>", ["a@b.io:mailto:a@b.io"]],
  ["a link with no words", "[](https://a.io)", ["https://a.io:https://a.io"]],
  ["links by reference", "[a][1] and [1]\n\n[1]: https://a.io", ["a:https://a.io  and  1:https://a.io"]],
  ["bullets", "- a\n* b\n+ c", ["- a", "- b", "- c"]],
  ["bullets in bullets, by two spaces", "- a\n  - b\n    - c\n- d", ["- a", "  - b", "    - c", "- d"]],
  ["bullets in bullets, by four spaces", "- a\n    - b\n        - c", ["- a", "  - b", "    - c"]],
  ["bullets in numbers, by two spaces", "1. a\n  - b\n  - c\n2. d\n  - e", ["1. a", "  - b", "  - c", "1. d", "  - e"]],
  ["bullets in numbers in a quote", "> 1. a\n>   - b", [">", "  1. a", "    - b"]],
  ["numbers to the left of a list that took another", " 1. a\n   - b\n1) c", ["1. a", "  - b", "1(1). c"]],
  ["links by reference, after what they refer to", "[1]: https://a.io\n\n[a][1]", ["a:https://a.io"]],
  ["bullets in numbers, by three spaces", "1. a\n   - b\n2. c", ["1. a", "  - b", "1. c"]],
  ["numbers in bullets", "- a\n  1. b\n  2. c", ["- a", "  1. b", "  1. c"]],
  ["two lists to the right of an item", "1. a\n  - b\n  1. c", ["1. a", "  - b", "  1. c"]],
  ["a bullet after a number that has one", "1. a\n  - b\n\n* c", ["1. a", "  - b", "- c"]],
  ["a number list after a bullet list", "- a\n\n1. b", ["- a", "1. b"]],
  ["a list after a list of the same sort", "1. a\n\n1) b\n2) c", ["1. a", "1(1). b", "1. c"]],
  ["a number to start at", "3. a\n4. b", ["1(3). a", "1. b"]],
  ["a number that is too high", "999999999. a", ["1(999999). a"]],
  ["tasks", "- [ ] a\n- [x] b\n- [X] c\n- d", ["- [ ] a", "- [x] b", "- [x] c", "- d"]],
  ["tasks with numbers", "1. [x] a", ["- [x] a"]],
  ["tasks with no text", "- [ ]\n- [x]", ["- [ ]", "- [x]"]],
  ["what is not a task", "- [x]a\n- [y] b", ["- [x]a", "- [y] b"]],
  ["more paragraphs in an item", "- a\n\n  b\n\n      c", ["- a", "  b", "  c"]],
  ["items that start with something else", "- ```\n  a\n  ```\n- # b\n-", ["-", "  ``` a", "-", "  # b", "-"]],
  ["quotes", "> a\nb\n>\n> c\n\n> d", ["> a b", "> c", "> d"]],
  ["quotes of something else", "> - a\n>   b\n> - c\n>\n> d", [">", "  - a b", "  - c", "> d"]],
  ["quotes in quotes", "> a\n>\n> > b", ["> a", "  > b"]],
  ["items with two paragraphs in quotes", "> a\n>\n> - b\n>\n>   c", ["> a", "  - b", "    c"]],
  ["dividers", "a\n---\n***", ["a", "---", "---"]],
  ["code", "```ts title=a\na\n\n  b\n```\n~~~\n~~~", ["```ts title=a a||  b", "```"]],
  ["what is indented", "    a\n\n        # b", ["a", "# b"]],
  ["pending blocks with brackets", "::pending[a [x] b]", ["::a [x] b"]],
  ["pending blocks with something after them", "::pending[a]{b=c}", ["::a"]],
  ["a heading of two lines", "# a<br>b", ["# a|b"]],
  ["a pending block", "a\n::pending[Risks:  what *could* slip]\n::pending", ["a", "::Risks: what *could* slip", "::"]],
  ["words with colons", "key:value 10:30 :a[b] ::toc", ["key:value 10:30 :a[b] ::toc"]],
  ["words with dollars and tildes", "$x^2$ ~5~ to ~6", ["$x^2$ ~5~ to ~6"]],
  ["nothing", " \n\n", []],
])("[PROSE-16] %s are read", (...[, markdown, shape]) => {
  expect(readFrom(markdown)).toStrictEqual({ shape, notices: [] });
});

test.each<[string, string[]]>([
  ["[a](javascript:alert)", ["[a](javascript\\:alert)"]],
  ["[a](JavaScript:alert)", ["[a](JavaScript\\:alert)"]],
  ["[a](data:text/html,x)", ["[a](data\\:text/html,x)"]],
  ["[a](vbscript:x)", ["[a](vbscript\\:x)"]],
  ["[a](./b.md)", ["[a](./b.md)"]],
  ["**[a](b)**", ["[a](b):bold"]],
  ["[a][1]\n\n[1]: b", ["[a][1]"]],
])("[PROSE-16] %s is no link, and a notice says so", (markdown, shape) => {
  expect(readFrom(markdown)).toStrictEqual({ shape, notices: [matching(/^A link must start with https:\/\/, http:\/\/, mailto: or #, so this is plain text: \[a\]/u)] });
});

test.each<[string, string[], string]>([
  ["![a](https://a.io)", ["![a](https://a.io)"], "![a](https://a.io)"],
  ["**![a](https://a.io)**", ["![a](https://a.io):bold"], "![a](https://a.io)"],
  ["<u>", ["<u>"], "<u>"],
  ["<div>\n\na", ["<div>", "a"], "<div>"],
  ["| a | b |\n|---|---|\n| 1 | 2 |", ["| a | b ||| - | - ||| 1 | 2 |"], "| a | b | | - | - | | 1 | 2 |"],
  ["::toc", ["::toc"], "::toc"],
  [":::pending[x]\n:::", [":::pending[x]|:::"], ":::pending[x] :::"],
  ["a <!X <br> b", ["a <!X <br> b"], "<!X <br>"],
  ["- a\n\n  <div>", ["- a", "  <div>"], "<div>"],
  ["[1][1] a[^1]\n\n[1]: https://a.io\n\n[^1]: b", ["1:https://a.io  a[^1]", "[^1]: b"], "[^1]"],
  [":::note\na\n:::", [":::note|a|:::"], ":::note a :::"],
  ["a[^1]\n\n[^1]: b", ["a[^1]", "[^1]: b"], "[^1]"],
  ["[a]: https://a.io", ["[a]: https://a.io"], "[a]: https://a.io"],
  [`<a ${"b".repeat(60)}>`, [`<a ${"b".repeat(60)}>`], `<a ${"b".repeat(57)}…`],
])("[PROSE-16] %s stays as text, and a notice says so", (...[markdown, shape, named]) => {
  const read = readFrom(markdown);

  expect(read.shape).toStrictEqual(shape);
  expect(read.notices).toContain(`Not supported, so this is plain text: ${named}`);
});

test("[PROSE-16] a notice is there once", () => {
  expect(parseMarkdown("<u>a<u>").notices).toStrictEqual(["Not supported, so this is plain text: <u>"]);
});

test.each<[string, string, RegExp]>([
  ["a fence that is never closed", "a\n```ts\nb", /^A code fence is never closed/u],
  ["a fence around it all", "```markdown\n# a\n```", /^All of it is one block of code/u],
  ["a fence around it all", "```md\n# a\n```", /^All of it is one block of code/u],
  ["new lines that are not", String.raw`# a\n\nbcd`, /^It has \\n as two characters/u],
])("[PROSE-16] %s has a notice", (...[, markdown, notice]) => {
  expect(parseMarkdown(markdown).notices).toStrictEqual([expect.stringMatching(notice)]);
});

test.each(["```md\na\n```\n\nb", "```markdowns\na\n```", "```amd\na\n```", "```ts\na\n```", "a\\nb\nc", "a\nb\\nc", "a\\nb\nc\\nd\n", "# md"])("[PROSE-16] %j has no notice", (markdown) => {
  expect(parseMarkdown(markdown).notices).toStrictEqual([]);
});

test.each([
  ["styles", "**b** *i* ~~s~~ `c` [l](https://a.io) **_bi_**"],
  ["one style in another, the longer outside", "*i **b** i* **b *i* b**"],
  ["a link with a style in it", "[**a** b](https://a.io) **[a](https://a.io) b**"],
  ["bare addresses", "https://a.io/b_c and a@b.io"],
  ["what needs no escape", "snake_case, 2 * 3, [x], key:value, a < b & c, #1, C# ~5"],
  ["what does", "\\*a\\*\n\n\\# a\n\n1\\. a\n\n\\- a\n\n\\> a\n\n\\`a\\`\n\n\\[a]\\(b)"],
  ["what needs no escape beside a link", "snake_case [a](https://a.io) [https://a.io](https://b.io) https://a.io"],
  ["a bare address beside what needs an escape", "\\*a\\* [https://a.io](https://a.io)"],
  ["what would be a line with its bullet", "- \\--\n\n* [ ] a\n\n- b\n\n* [ ] c"],
  ["what would be a line with the other bullet", "- [ ] a\n\n* \\*\\*"],
  ["code with a title", "```ts a b\n```"],
  ["line breaks", "a\\\nb\\\n\\\nc"],
  ["lists", "- a\n- b\n  - c\n    1. d\n    2. e\n- [ ] f".replace("\n- [ ] f", "\n\n* [ ] f")],
  ["tasks", "- [ ] a\n- [x] b\n- [ ]\n- [x] *c*"],
  ["a number to start at", "3. a\n4. b"],
  ["lists after each other", "1. a\n\n1) b\n2) c"],
  ["nested lists that start at a number", "- a\n\n  3. b"],
  ["nested lists that start empty", "- a\n\n  -\n  - b"],
  ["nested lists that start with lists", "- a\n\n  - b\n  - - c\n- d\n\n  - -"],
  ["items with more in them", "- a\n\n  b\n\n  - c\n\n  ```\n  d\n  ```\n- e"],
  ["items that start with something else", "- ```\n  a\n  ```\n- # b\n-"],
  ["two lists in an item", "- a\n  - b\n  * [ ] c"],
  ["quotes", "> a\n>\n> b\n>\n> - c\n>\n> d\n>\n> > e"],
  ["code", "```ts title=a\na\n\n  b\n```\n\n```\n```\n\n````md\n```\n````"],
  ["the rest", "# a `b`\n\n###### c\n\n---\n\n::pending[Risks: what *could* slip]\n\n::pending[]\n\n#"],
])("[PROSE-16] %s are written as they were read", (_, markdown) => {
  expect(printMarkdown(docFrom(markdown).children)).toBe(markdown);
});

const bold = (text: string): Node => schema.text(text, [schema.mark("bold")]);

const printed = (...nodes: Node[]): string => printMarkdown([schema.nodes.textblock.create(null, nodes)]);

test("[PROSE-16] no blank at the end of a style is in it", () => {
  expect(printed(schema.text("x"), bold("  a  "), schema.text("y"))).toBe("x  **a**  y");
  expect(printed(bold("a"), schema.text("b"), bold(" "), schema.text("c"))).toBe("**a**b c");
  expect(printed(bold("a b"))).toBe("**a b**");
  expect(printed(schema.text("a"), bold(" "), bold("\n"), schema.text(" b"))).toBe("a\\\nb");
  expect(printed(bold("a "), schema.text("\n"), bold(" b"))).toBe("**a**\\\n**b**");
  expect(printed(schema.text(" \n a"), bold(" \n "))).toBe("a");
  expect(printed(bold("a\n\nb"))).toBe("**a\\\n\\\nb**");
});

test("[PROSE-16] a heading is written on one line", () => {
  expect(printMarkdown(docFrom("# a<br>b").children)).toBe("# a b");
});

test("[PROSE-16] a plan is written without what would end it", () => {
  expect(printMarkdown([schema.nodes.pending.create({ intent: "a [b]\n\\c" })])).toBe("::pending[a (b) /c]");
});

test("[PROSE-16] an empty paragraph is not written, and does not split a list", () => {
  const item = schema.nodes.textblock.create({ kind: "bullet" }, schema.text("a"));
  const held = item.type.create({ ...item.attrs, depth: 1 }, item.content);
  const quote = schema.nodes.textblock.create({ kind: "quote" });

  expect(printMarkdown([quote, held, quote, held])).toBe("> - a\n> - a");

  expect(printMarkdown([item, schema.nodes.textblock.create(null, schema.text(" ")), item, schema.nodes.textblock.create({ kind: "quote" })])).toBe("- a\n- a\n\n>");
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
