import { expect, test } from "vitest";
import type { Node } from "prosemirror-model";
import type { DocOp } from "@agentpages/protocol";
import { docFrom, done, idsIn, textOf } from "./support/prose.ts";
import { shapes } from "./support/prose-plan.ts";

/** What an agent reads of a document, without the lines of ids. */
const markdownOf = (doc: Node): string => textOf(doc, { kind: "document" }).split("\n").filter((line) => !line.startsWith("@")).join("\n");

const written = (markdown: string): Node => done(docFrom(""), { op: "insert", at: { root: true }, side: "end", content: { markdown } }).doc;

const after = (doc: Node, ...ops: DocOp[]): Node => done(doc, ...ops).doc;

test("[DOC-1] an agent adds, rewords and removes a paragraph", () => {
  const doc = after(written("one"), { op: "insert", at: { find: "one" }, side: "after", content: { markdown: "two" } });
  const reworded = after(doc, { op: "replace", target: { find: "two" }, content: { text: "three" }, force: true });

  expect(markdownOf(reworded)).toBe("one\nthree");
  expect(markdownOf(after(reworded, { op: "delete", target: { find: "one" }, force: true }))).toBe("three");
});

test("[DOC-2] an agent styles quoted words, or writes the styles as Markdown", () => {
  const doc = written("a b c d");
  const styled = after(doc, { op: "format", target: { find: "a" }, bold: true }, { op: "format", target: { find: "b" }, italic: true }, { op: "format", target: { find: "c" }, strike: true }, { op: "format", target: { find: "d" }, code: true });

  expect(markdownOf(styled)).toBe("**a** *b* ~~c~~ `d`");
  expect(markdownOf(written("**a** *b* ~~c~~ `d`"))).toBe("**a** *b* ~~c~~ `d`");
});

test("[DOC-3] [DOC-4] [DOC-5] an agent underlines, highlights and colours words, and reads them back as it can write them", () => {
  const doc = after(written("a b c"), { op: "format", target: { find: "a" }, underline: true }, { op: "format", target: { find: "b" }, highlight: "green" }, { op: "format", target: { find: "c" }, color: "red" });
  const markdown = '<u>a</u> <mark color="green">b</mark> <font color="red">c</font>';

  expect(markdownOf(doc)).toBe(markdown);
  expect(written(markdown).eq(after(doc, { op: "format", target: { root: true } }))).toBe(true);
});

test("[DOC-7] a link to a heading keeps working after the heading is renamed", () => {
  const doc = written("## Risks\n\nSee [the risks](#risks).");
  const [heading] = idsIn(doc);
  const renamed = after(doc, { op: "replace", target: { find: "Risks" }, content: { text: "Dangers" } });

  expect(markdownOf(renamed)).toBe(`## Dangers\nSee [the risks](#${String(heading)}).`);
});

test("[DOC-8] an agent writes line breaks, and they stay", () => {
  const doc = written("one\\\ntwo");

  expect([markdownOf(doc), doc.childCount]).toStrictEqual(["one\\\ntwo", 1]);
  expect(markdownOf(after(doc, { op: "replace", target: { find: "two" }, content: { text: "2" } }))).toBe("one\\\n2");
});

test("[DOC-9] [DOC-12] [DOC-77] an agent makes a block a heading, sets its level and aligns it, and it stays the same block", () => {
  const doc = written("Risks\n\nmore");
  const [id = ""] = idsIn(doc);
  const heading = after(doc, { op: "set", target: { blocks: [id] }, level: 2, align: "center" });
  const lower = after(heading, { op: "set", target: { find: "Risks" }, level: 4 });

  expect(shapes(lower)).toStrictEqual(["#### Risks", "more"]);
  expect(idsIn(lower)).toStrictEqual(idsIn(doc));
  expect(textOf(lower, { kind: "outline" })).toContain(`@${id} `);
  expect(textOf(lower, { kind: "block", id })).toMatch(/^@\w+ [0-9a-f]{8} align=center\n#### Risks\n/u);
});

test("[DOC-10] [DOC-11] an agent sets the fonts and the width of a document", () => {
  const doc = after(written("a"), { op: "set", target: { root: true }, font: "serif", headingFont: "sans", width: "wide" });

  expect(textOf(doc, { kind: "outline" }).split("\n")[0]).toMatch(/ font=serif headingFont=sans width=wide$/u);
});

test("[DOC-13] [DOC-14] [DOC-15] [DOC-16] an agent writes nested lists, numbers from a start, ticks tasks and switches a list's kind", () => {
  const doc = written("- a\n    - b\n\n3. c\n4. d\n\n- [ ] e");
  const ids = idsIn(doc);
  const changed = after(doc, { op: "set", target: { find: "e" }, checked: true }, { op: "set", target: { blocks: [String(ids[2]), String(ids[3])] }, kind: "bullet" }, { op: "set", target: { blocks: [String(ids[0])] }, start: 7 });

  expect(shapes(doc)).toStrictEqual(["- a", "  - b", "1(3). c", "1. d", "- [ ] e"]);
  expect(shapes(changed)).toStrictEqual(["1(7). a", "  - b", "- c", "- d", "- [x] e"]);
  expect(idsIn(changed)).toStrictEqual(ids);
});

test("[DOC-17] [DOC-18] an agent makes a bullet a toggle, and wraps blocks in a quote and out of it again", () => {
  const doc = written("- More\n    - hidden\n\nwise words");
  const [toggle = "", , words = ""] = idsIn(doc);
  const shaped = after(doc, { op: "set", target: { blocks: [toggle] }, kind: "toggle" }, { op: "set", target: { blocks: [words] }, kind: "quote" });

  expect(markdownOf(shaped)).toBe("<details><summary>More</summary></details>\n  - hidden\n> wise words");
  expect(shapes(after(shaped, { op: "set", target: { blocks: [words] }, kind: "paragraph" }))).toStrictEqual(["v More", "  - hidden", "wise words"]);
});

test("[DOC-19] [DOC-20] an agent inserts a divider and a table of contents, whose entries it never types", () => {
  const doc = after(written("# Plan\n\n## One"), { op: "insert", at: { find: "Plan" }, side: "after", content: { markdown: "::toc\n\n---" } });

  expect(shapes(doc)).toStrictEqual(["# Plan", "::toc", "---", "## One"]);
  expect(markdownOf(doc)).toBe("# Plan\n::toc\n---\n## One");
});

test("[DOC-21] an agent adds a footnote and removes it, and the numbers are the page's", () => {
  const doc = after(written("We ship."), { op: "replace", target: { find: "ship." }, content: { markdown: "ship[^when].\n\n[^when]: On Friday." } });
  const [, note = ""] = idsIn(doc);

  expect(markdownOf(doc)).toBe(`We ship[^${note}].\n[^${note}]: On Friday.`);
  expect(markdownOf(after(doc, { op: "delete", target: { blocks: [note] }, force: true }))).toBe("We ship.");
});

test("[DOC-76] an agent moves blocks by id", () => {
  const doc = written("a\n\nb\n\nc");
  const [first = "", , last = ""] = idsIn(doc);

  expect(shapes(after(doc, { op: "move", target: { blocks: [first] }, at: { blocks: [last] }, side: "after" }))).toStrictEqual(["b", "c", "a"]);
});
