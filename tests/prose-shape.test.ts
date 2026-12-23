import { proseModel } from "@agentpages/prose";
import type { DocOp } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { expect, test } from "vitest";
import { shapes } from "./support/prose-plan.ts";
import { doneBy, editedIn, merging, readText, refusalOf, save, writtenAs } from "./support/prose-live.ts";
import { containing, docFrom, done, idsIn, matching, refused, shapeOf, textOf } from "./support/prose.ts";

/** The document after some ops, and which block each one is. */
const after = (doc: Node, ...ops: DocOp[]): Record<string, string> => {
  const edited = done(doc, ...ops).doc;
  const ids = idsIn(edited);
  return Object.fromEntries(shapes(edited).map((shape, at) => [String(ids[at]), shape]));
};

const list = (): Node => docFrom("# A\n\n- b\n  - c\n- d\n\ne");

const move = (blocks: string[], place: Pick<Extract<DocOp, { op: "move" }>, "at" | "side">): DocOp => ({ op: "move", target: { blocks }, ...place });

test.each<[string, DocOp, string[]]>([
  ["after another", move(["a1"], { at: { blocks: ["a4"] }, side: "after" }), ["a0 # A", "a3 - d", "a4 e", "a1 - b", "a2   - c"]],
  ["before another", move(["a4"], { at: { blocks: ["a1"] }, side: "before" }), ["a0 # A", "a4 e", "a1 - b", "a2   - c", "a3 - d"]],
  ["into an item", move(["a3"], { at: { blocks: ["a1"] }, side: "end" }), ["a0 # A", "a1 - b", "a2   - c", "a3   - d", "a4 e"]],
  ["to the top of an item", move(["a4"], { at: { find: "b" }, side: "start" }), ["a0 # A", "a1 - b", "a4   e", "a2   - c", "a3 - d"]],
  ["out of an item", move(["a2"], { at: { blocks: ["a1"] }, side: "after" }), ["a0 # A", "a1 - b", "a2 - c", "a3 - d", "a4 e"]],
  ["to the start", move(["a3", "a2"], { at: { root: true }, side: "start" }), ["a2   - c", "a3 - d", "a0 # A", "a1 - b", "a4 e"]],
  ["to the end", move(["a0"], { at: { root: true }, side: "end" }), ["a1 - b", "a2   - c", "a3 - d", "a4 e", "a0 # A"]],
])("[PROSE-33] blocks move %s, with their ids and what they hold", (...[, op, shape]) => {
  expect(Object.entries(after(list(), op)).map(([id, line]) => `${id} ${line}`)).toStrictEqual(shape);
});

test("[PROSE-33] blocks do not move into themselves", () => {
  expect(refused(list(), move(["a1"], { at: { blocks: ["a2"] }, side: "after" }))).toMatchObject({ code: "wrong_target", error: "InvalidParams" });
  expect(refused(list(), move(["a1"], { at: { blocks: ["a3"] }, side: "after" }), { op: "replace", target: { find: "c" }, content: { text: "x" } })).toMatchObject({ code: "overlap" });
});

test.each<[string, Omit<Extract<DocOp, { op: "set" }>, "op" | "target">, string]>([
  ["a kind", { kind: "quote" }, "> e"],
  ["a heading", { level: 3 }, "### e"],
  ["a task", { checked: true }, "- [x] e"],
  ["a task that is not done", { checked: false }, "- [ ] e"],
  ["a number", { start: 4 }, "1(4). e"],
  ["a number that is too high", { start: 9_999_999 }, "1(999999). e"],
  ["code", { language: "ts" }, "``` ts e".replace("``` ", "```")],
  ["a toggle", { kind: "toggle" }, "v e"],
])("[PROSE-33] a block becomes %s and keeps its id", (...[, attrs, shape]) => {
  expect(after(list(), { op: "set", target: { find: "e" }, ...attrs })).toMatchObject({ a4: shape });
});

test("[PROSE-33] a kind leaves nothing of the one before, and one attribute leaves the rest", () => {
  const doc = docFrom("### a\n\n- [x] b\n\n3. c\n\n```ts\nd\n```");
  const plain = done(doc, { op: "set", target: { blocks: ["a0", "a1", "a2", "a3"] }, kind: "paragraph" }).doc;
  const aligned = done(doc, { op: "set", target: { blocks: ["a0"] }, align: "center" }).doc;

  expect(plain.children.map(({ attrs }): unknown => attrs.level)).toStrictEqual([1, 1, 1, 1]);
  expect(plain.children.map(({ attrs }): unknown[] => [attrs.checked, attrs.start, attrs.language])).toStrictEqual(Array.from({ length: 4 }, () => [false, null, ""]));
  expect(aligned.child(0).attrs).toMatchObject({ kind: "heading", level: 3, align: "center" });
  expect(textOf(aligned, { kind: "outline" })).toMatch(/^@a0 [0-9a-f]{8} align=center ### a$/mu);
  expect(done(aligned, { op: "set", target: { blocks: ["a0"] }, align: "left" }).doc.eq(doc)).toBe(true);
});

test("[PROSE-33] only the first of some blocks starts a list at a number", () => {
  expect(shapes(done(docFrom("a\n\nb"), { op: "set", target: { blocks: ["a1", "a0"] }, kind: "ordered", start: 3 }).doc)).toStrictEqual(["1(3). a", "1. b"]);
});

test("[PROSE-33] the look of a document is set on all of it, and read on its first line", () => {
  const { doc, text, notices } = done(list(), { op: "set", target: { root: true }, font: "serif", width: "wide" });

  expect(text).toMatch(/^@root [0-9a-f]{8} font=serif width=wide$/u);
  expect(notices).toStrictEqual([]);
  expect(textOf(doc, { kind: "outline" })).toMatch(/^@root [0-9a-f]{8} font=serif width=wide\n/u);
  expect({ ...done(doc, { op: "set", target: { root: true }, headingFont: "mono" }).doc.attrs }).toStrictEqual({ font: "serif", headingFont: "mono", width: "wide" });
});

test.each<[DocOp, RegExp]>([
  [{ op: "set", target: { root: true }, kind: "quote" }, /`font`/u],
  [{ op: "set", target: { find: "e" }, font: "mono" }, /whole document/u],
  [{ op: "set", target: { root: true }, font: "mono", kind: "quote" }, /an op each/u],
  [{ op: "split", target: { find: "e" } }, /Nothing comes after/u],
  [{ op: "join", target: { blocks: ["a1"] } }, /two or more/u],
])("[PROSE-11] %j is refused", (op, message) => {
  expect(refused(list(), op)).toMatchObject({ code: "wrong_target", error: "InvalidParams", message: matching(message), opIndex: 0 });
});

test("[PROSE-11] a divider has no kind, and no words to join", () => {
  const doc = docFrom("a\n\n---");

  expect(refused(doc, { op: "set", target: { blocks: ["a0", "a1"] }, kind: "quote" })).toMatchObject({ code: "wrong_target", message: "ops[0]: Block a1 is a divider, not text." });
  expect(refused(doc, { op: "join", target: { blocks: ["a0", "a1"] } })).toMatchObject({ code: "wrong_target" });
});

const spans = (doc: Node, ...ops: DocOp[]): string[] => done(doc, ...ops).doc.children.map(shapeOf);

test("[PROSE-21] words are styled, and more than one way", () => {
  const doc = docFrom("one two three");

  expect(spans(doc, { op: "format", target: { find: "two" }, bold: true, underline: true, highlight: "green", color: "red" })).toStrictEqual(["one  two:underline,highlight=green,color=red,bold  three"]);
  expect(spans(doc, { op: "format", target: { find: "one two" }, italic: true }, { op: "format", target: { find: "two three" }, strike: true })).toStrictEqual(["one :italic two:italic,strike  three:strike"]);
  expect(spans(doc, { op: "format", target: { blocks: ["a0"] }, code: true })).toStrictEqual(["one two three:code"]);
  expect(spans(doc, { op: "format", target: { find: "one" }, highlight: "blue" }, { op: "format", target: { find: "one" }, highlight: "gray" })).toStrictEqual(["one:highlight=gray  two three"]);
});

test("[PROSE-21] a style goes when it is false, and a style that is not named stays", () => {
  const doc = docFrom("<u>**one**</u> <mark>two</mark> <font color=\"red\">three</font> [four](https://a.io)");

  expect(spans(doc, { op: "format", target: { root: true }, bold: false, highlight: false, color: false, link: false })).toStrictEqual(["one:underline  two three four"]);
});

test("[PROSE-21] a link is added, changed and refused", () => {
  const doc = docFrom("a [b](https://a.io)");

  expect(spans(doc, { op: "format", target: { find: "b" }, link: "https://c.io" })).toStrictEqual(["a  b:https://c.io"]);
  expect(refused(doc, { op: "format", target: { find: "a" }, link: "javascript:alert(1)" })).toMatchObject({ code: "bad_link", error: "InvalidParams" });
});

test("[PROSE-21] code has no style", () => {
  const doc = docFrom("```\na b\n```\n\na");

  expect(spans(doc, { op: "format", target: { root: true }, bold: true })).toStrictEqual(["``` a b", "a:bold"]);
  expect(refused(doc, { op: "format", target: { find: "a b" }, bold: true })).toMatchObject({ code: "wrong_target", message: matching(/Code has no styles/u) });
});

test("[PROSE-33] a block is split after some words, and joined again", () => {
  const doc = docFrom("- [x] one **two** three\n  - under");
  const split = done(doc, { op: "split", target: { find: "two" } }).doc;
  const [first = "", second = ""] = idsIn(split);

  expect(split.children.map(shapeOf)).toStrictEqual(["- [x] one  two:bold", "- [ ] three", "  - under"]);
  expect([first, second]).toStrictEqual(["a0", matching(/^[a-z][a-z2-9]{4}$/u)]);
  expect(done(split, { op: "join", target: { blocks: [second, first] } }).doc.eq(doc)).toBe(true);
});

test("[PROSE-33] joined blocks have a space between words, and code a new line", () => {
  expect(spans(docFrom("a\n\nb\n\nc"), { op: "join", target: { blocks: ["a0", "a1", "a2"] } })).toStrictEqual(["a b c"]);
  expect(spans(docFrom("```\na\n```\n\nb"), { op: "join", target: { blocks: ["a0", "a1"] } })).toStrictEqual(["``` a|b"]);
  expect(refused(docFrom("a\n\nb\n\nc"), { op: "join", target: { blocks: ["a0", "a2"] } })).toMatchObject({ code: "blocks_apart" });
});

const numbered = (): Node => docFrom("One[^n1]. Two[^n2].\n\nend\n\n[^n1]: First *note*\n\n[^n2]: Second");

/** A document with its footnotes, as an agent writes it. */
const noted = (): Node => done(docFrom(""), { op: "insert", at: { root: true }, side: "end", content: { markdown: "One[^1]. Two[^2].\n\nend\n\n[^1]: First *note*\n\n[^2]: Second" } }).doc;

const readOf = (doc: Node): string => textOf(doc, { kind: "document" }).split("\n").filter((line) => !line.startsWith("@")).join("\n");

test("[PROSE-22] footnotes get ids, which their numbers name", () => {
  const doc = noted();
  const [, , first, second] = idsIn(doc);

  expect(numbered().childCount).toBe(4);
  expect(readOf(doc)).toBe(`One[^${first}]. Two[^${second}].\nend\n[^${first}]: First *note*\n[^${second}]: Second`);
  expect(textOf(doc, { kind: "search", text: "one. two" })).toMatch(/^nth 1 @/u);
});

test("[PROSE-22] a footnote added in the middle goes to the end, and text added at the end goes before it", () => {
  const { doc } = done(noted(), { op: "insert", at: { find: "end" }, side: "after", content: { markdown: "[^x]\n\n[^x]: Third" } }, { op: "insert", at: { root: true }, side: "end", content: { markdown: "last" } });
  const ids = idsIn(doc);

  expect(readOf(doc)).toBe(`One[^${ids[3]}]. Two[^${ids[4]}].\nend[^${ids[5]}]\nlast\n[^${ids[3]}]: First *note*\n[^${ids[4]}]: Second\n[^${ids[5]}]: Third`);
});

test("[PROSE-22] a footnote and its number go together", () => {
  const doc = noted();
  const [, , first = ""] = idsIn(doc);
  const byNote = done(doc, { op: "delete", target: { blocks: [first] }, force: true });
  const byNumber = done(doc, { op: "delete", target: { find: "One. " } });

  expect(readOf(byNote.doc)).toMatch(/^One\. Two\[\^\w+\]\.\nend\n\[\^\w+\]: Second$/u);
  expect(byNote.notices).toStrictEqual([`Footnote ${first} is gone, and so is its number.`]);
  expect(readOf(byNumber.doc)).toMatch(/^Two\[\^\w+\]\.\nend\n\[\^\w+\]: Second$/u);
  expect(byNumber.notices).toStrictEqual(['Footnote "First note" went with its number.']);
});

test("[PROSE-22] new words keep the number of a footnote, and Markdown keeps it by its name", () => {
  const doc = noted();
  const [, , first = ""] = idsIn(doc);

  expect(readOf(done(doc, { op: "replace", target: { find: "One." }, content: { text: "Uno." } }).doc)).toContain(`Uno[^${first}]. Two`);
  expect(readOf(done(doc, { op: "replace", target: { find: "One." }, content: { markdown: `Uno[^${first}]!` } }).doc)).toContain(`Uno[^${first}]! Two`);
});

test("[PROSE-22] a number without a footnote is plain text", () => {
  const { doc, notices } = done(docFrom("a"), { op: "insert", at: { root: true }, side: "end", content: { markdown: "b[^abcde]" } });

  expect(shapes(doc)).toStrictEqual(["a", "b[^abcde]"]);
  expect(notices).toStrictEqual(["There is no footnote abcde, so [^abcde] is plain text."]);
});

test("[PROSE-21] a link to a heading by its words is one by its id, and one that leads nowhere has a notice", () => {
  const { doc, notices } = done(docFrom("a"), { op: "insert", at: { root: true }, side: "end", content: { markdown: "## The big Risks!\n\n[see](#the-big-risks) [x](#none)" } });
  const [, heading] = idsIn(doc);

  expect(shapeOf(doc.child(2))).toBe(`see:#${heading}   x:#none`);
  expect(notices).toStrictEqual([containing("No heading is #none")]);
  expect(done(doc, { op: "delete", target: { find: "a" }, force: true }).notices).toStrictEqual([]);
});

test.each<[string, string, string[]]>([
  ["styles with tags", '<u>a</u> <mark>b</mark> <mark color="blue">c</mark> <font color=red>d **e**</font>', ["a:underline   b:highlight=yellow   c:highlight=blue   d :color=red e:color=red,bold"]],
  ["tags in tags", "<u>a <mark>b</mark></u>", ["a :underline b:underline,highlight=yellow"]],
  ["a toggle", "<details>\n<summary>More **so**</summary>\n\n- a\n\n  b\n\n</details>\n\nc", ["v More  so:bold", "  - a", "    b", "c"]],
  ["a toggle with no empty lines", "<details><summary>More</summary>a *b*</details>", ["v More", "  a  b:italic"]],
  ["a toggle in a toggle", "<details><summary>a</summary>\n\n<details><summary>b</summary>\n\nc\n\n</details>\n\n</details>", ["v a", "  v b", "    c"]],
  ["a toggle in an item", "- a\n\n  <details><summary>b</summary>\n\n  c\n\n  </details>", ["- a", "  v b", "    c"]],
  ["a table of contents", "a\n\n::toc", ["a", "::toc"]],
])("[PROSE-16] %s are read and written back", (...[, markdown, shape]) => {
  const doc = docFrom(markdown);

  expect(doc.children.map(shapeOf)).toStrictEqual(shape);
});

test.each([["<u>a"], ["a</u>"], ['<mark color="mauve">a</mark>'], ["<details>\n\na"], ["</details>"], ["<summary>a</summary>"]])("[PROSE-16] %s is plain text", (markdown) => {
  expect(docFrom(markdown).textContent.replaceAll(/\s/gu, "")).toBe(markdown.replaceAll(/\s/gu, ""));
});

test("[PROSE-33] the look of a document is written into Yjs, and goes back with a revision", () => {
  const document = writtenAs("a");
  const then = [...document.parts];
  editedIn(document, { op: "set", target: { root: true }, font: "serif", width: "wide" });
  editedIn(document, { op: "set", target: { root: true }, font: "mono" });
  const look = readText(document).split("\n")[0];
  save(document, proseModel.restore(document, then));

  expect(look).toMatch(/^@root [0-9a-f]{8} font=mono width=wide$/u);
  expect(readText(document).split("\n")[0]).toMatch(/^@root [0-9a-f]{8}$/u);
});

test.each<[string, unknown]>([
  ["font", "Comic Sans"],
  ["width", 3],
  ["color", "red"],
])("[PROSE-12] a look with the %s %j is refused", (name, value) => {
  const document = writtenAs("a");
  const update = doneBy(document, (...[, yjs]) => {
    yjs.getMap("look").set(name, value);
  });

  expect(refusalOf(merging(document, update))).toMatchObject({ error: "InvalidParams" });
});

const SECTIONS = "# One\n\na\n\n## Two\n\nb\n\n# Last";

/** The notices of a move to the end, and of a delete, of the same blocks. */
const toldOf = (...blocks: string[]): string[][] =>
  [move(blocks, { at: { root: true }, side: "end" }), { op: "delete", target: { blocks }, force: true } as const].map((op) => done(docFrom(SECTIONS), op).notices);

const alone = (heading: string): string => `Only the heading "${heading}" went, and what is under it stayed. For the whole section, name each of its blocks.`;

test("[PROSE-8] a heading that goes without any of its section is told, and no other", () => {
  expect([["a0"], ["a2", "a1"], ["a0", "a2"], ["a0", "a1"], ["a1"], ["a0", "a1", "a2", "a3"]].map((ids) => toldOf(...ids))).toStrictEqual([
    [[alone("One")], [alone("One")]],
    [[alone("Two")], [alone("Two")]],
    [[alone("Two")], [alone("Two")]],
    [[], []],
    [[], []],
    [[], []],
  ]);
  expect(done(docFrom(SECTIONS), { op: "delete", target: { blocks: ["a4"] }, force: true }).notices).toStrictEqual([]);
});
