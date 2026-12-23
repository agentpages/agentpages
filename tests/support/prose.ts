import { edit, type EditResult, ATOM_LETTER, complete, parseMarkdown, read, schema } from "@agentpages/prose";
import { DOC_COLORS, DOC_KINDS, type DocNames, type DocOp, type DocView } from "@agentpages/protocol";
import * as fc from "fast-check";
import type { Node } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import { expect } from "vitest";

/** The author of what an agent writes. */
export const AGENT = { id: "agent" };

/** Numbers from 0 to 1 that are the same on every run. */
export const counting = (): (() => number) => {
  let last = 0;
  return () => {
    last = (last * 9301 + 49_297) % 233_280;
    return last / 233_280;
  };
};

/** A document of some blocks, with the ids a0, a1 and on. */
const docOf = (blocks: readonly Node[]): Node =>
  schema.node("doc", null, blocks.map((node, at) => node.type.create({ ...node.attrs, id: `a${String(at)}` }, node.content)));

/** A document of some Markdown, with the ids a0, a1 and on. */
export const docFrom = (markdown: string): Node => docOf(parseMarkdown(markdown).blocks);

export const withIds = (doc: Node, random: () => number): Node => {
  const transform = new Transform(doc);
  complete(transform, random);
  return transform.doc;
};

/** What the chips of a document in a test point to. */
export const NAMES: DocNames = {
  tabs: [{ id: "main", name: "Plan" }, { id: "t2", name: "Budget", parent: "main" }],
  enums: [{ id: "status", name: "Status", options: [{ id: "o1", name: "To do" }, { id: "o2", name: "Done", color: "green" }] }],
  people: [{ id: "ann", name: "Ann" }],
  me: "kim",
};

type Done = Extract<EditResult, { text: string }>;
type Refused = Extract<EditResult, { refusal: object }>;

/** An edit that must work. */
export const done = (doc: Node, ...ops: DocOp[]): Done & { doc: Node } => {
  const result = edit(doc, { ops, random: counting(), names: NAMES, by: AGENT });
  if ("refusal" in result) throw new Error(result.refusal.message);
  result.transform.doc.check();
  return { ...result, doc: result.transform.doc };
};

/** An edit that must not. */
export const refused = (doc: Node, ...ops: DocOp[]): Refused["refusal"] => {
  const result = edit(doc, { ops, random: counting(), names: NAMES, by: AGENT });
  if ("text" in result) throw new Error(`It did: ${result.text}`);
  return result.refusal;
};

export const textOf = (doc: Node, view: Exclude<DocView, { kind: "since" }>): string => {
  const result = read(doc, { view, names: NAMES });
  return "text" in result ? result.text : result.refusal.message;
};

const WORDS = ["plan", " ", "a", " b ", "*", "**", "_", "snake_case", "`", "``", "~", "~~", "#", "# ", "- ", "+ ", "1. ", "2) ", "> ", "[x]", "[ ] ", "](", "[", "]", "(", ")", "<", "<b>", "<u>", "</u>", "<mark>", "<details>", "</details>", "[^1]", "::toc", "&amp;", "&", "\\", "!", ":", "::pending[x]", ":a", "|", "---", "===", "```", "https://a.io/b", "www.a.io", "a@b.io", "^1", "\n", ".", ",", "é", "😀", "$x$", "\t", "“"];

const links = ["https://a.io", "https://a.io/(b)", "mailto:a@b.io", "#k3f9a", "http://x/y_z*"];

const colors = fc.option(fc.constantFrom(...DOC_COLORS));

const marks = fc.record({ bold: fc.boolean(), italic: fc.boolean(), underline: fc.boolean(), strike: fc.boolean(), code: fc.boolean(), highlight: colors, color: colors, link: fc.option(fc.constantFrom(...links)) }).map(({ link, highlight, color, ...styles }) =>
  (["bold", "italic", "underline", "strike", "code"] as const)
    .filter((name) => styles[name])
    .map((name) => schema.mark(name))
    .concat(highlight === null ? [] : [schema.mark("highlight", { color: highlight })], color === null ? [] : [schema.mark("color", { color })])
    .concat(link === null ? [] : [schema.mark("link", { href: link })]),
);

const noMarks = fc.constant<ReturnType<typeof schema.mark>[]>([]);

const letters = fc.array(fc.constantFrom(...WORDS), { minLength: 1, maxLength: 4 }).map((words) => words.join(""));

const inline = fc.tuple(letters, fc.oneof(noMarks, marks)).map(([text, on]) => schema.text(text, on));

const depth = fc.nat({ max: 3 });

const textblock = fc
  .record({
    attrs: fc.record({ kind: fc.constantFrom(...DOC_KINDS), depth, level: fc.integer({ min: 1, max: 6 }), checked: fc.boolean(), start: fc.option(fc.nat({ max: 99 })), language: fc.constantFrom("", "ts", "ts title", "a`b") }),
    words: fc.array(inline, { maxLength: 4 }),
  })
  .map(({ attrs, words }) => schema.nodes.textblock.create(attrs, words));

const otherBlock = fc.oneof(
  depth.map((at) => schema.nodes.divider.create({ depth: at })),
  depth.map((at) => schema.nodes.contents.create({ depth: at })),
  fc.tuple(depth, letters).map(([at, intent]) => schema.nodes.pending.create({ depth: at, intent })),
);

/** Whether a text starts with a check box, which Markdown reads as one. */
export const isBox = ({ textContent }: Node): boolean => /^\s*\[[ x]\](?:\s|$)/iu.test(textContent);

/** Any document, with ids. */
export const anyDoc: fc.Arbitrary<Node> = fc
  .array(fc.oneof({ weight: 6, arbitrary: textblock }, otherBlock), { maxLength: 7 })
  .filter((blocks) => !blocks.some(isBox))
  .map(docOf);

/** Markdown of any sort. */
export const anyMarkdown: fc.Arbitrary<string> = fc.array(fc.constantFrom(...WORDS, "\n\n", "\n- ", "\n  - ", "\n    ", "\n> ", "\n1. ", "[a](x)", "![a](b)", "[a]: b\n", "[^1]", "<br>", "\n| a |\n|-|\n", "<div>\n", ":::n\n"), { maxLength: 14 }).map((words) => words.join(""));

const marksOf = (node: Node): string => node.marks.map(({ type, attrs }) => String(attrs.href ?? (attrs.color === undefined ? type.name : `${type.name}=${String(attrs.color)}`))).join(",");

/** What an atom names, and the marks of a part of a block. */
const tagsOf = (node: Node): string[] => [...(node.isText ? [] : [String(node.attrs.note)]), ...(node.marks.length === 0 ? [] : [marksOf(node)])];

/** The text of a block, with the marks of each part of it and a bar for a line break. */
const spansOf = (node: Node): string =>
  node.children
    .map((child) => `${child.textContent.replaceAll(ATOM_LETTER, "^")}${tagsOf(child).map((tag) => `:${tag}`).join("")}`)
    .join(" ")
    .replaceAll("\n", "|");

const MARKERS: Record<string, (node: Node) => string> = {
  paragraph: () => "",
  heading: ({ attrs }) => `${"#".repeat(Number(attrs.level))} `,
  bullet: () => "- ",
  ordered: ({ attrs }) => `1${attrs.start === null ? "" : `(${String(attrs.start)})`}. `,
  check: ({ attrs }) => (attrs.checked === true ? "- [x] " : "- [ ] "),
  toggle: () => "v ",
  footnote: ({ attrs }) => `[${String(attrs.id)}] `,
  quote: () => "> ",
  code: ({ attrs }) => `\`\`\`${String(attrs.language)} `,
};

/** A block on one line. */
export const shapeOf = (node: Node): string => {
  const { kind, intent } = node.attrs;
  const named = { divider: "---", contents: "::toc" }[node.type.name];
  const start = named ?? (MARKERS[String(kind)]?.(node) ?? `::${String(intent)}`);
  return `${"  ".repeat(Number(node.attrs.depth))}${start}${spansOf(node)}`.trimEnd();
};

export const idsIn = (doc: Node): string[] => doc.children.map(({ attrs }) => String(attrs.id));

export const matching = (pattern: RegExp): unknown => expect.stringMatching(pattern);

export const containing = (text: string): unknown => expect.stringContaining(text);

/** What an agent reads of a document, without the lines of ids. */
export const markdownOf = (doc: Node): string => textOf(doc, { kind: "document" }).split("\n").filter((line) => !line.startsWith("@")).join("\n");

/** An empty document after an agent wrote Markdown in it. */
export const written = (markdown: string): Node => done(docFrom(""), { op: "insert", at: { root: true }, side: "end", content: { markdown } }).doc;

const SAMPLE_TABLE = `# Plan

| Item | Owner | Due |
| --- | :-: | --: |
| Ship | Ann | Fri |
| Test | Bob<br>- one<br>- two | Mon |`;

/** A heading, a 3-column table, and a trailing empty paragraph with ids. */
export const sampleTableDoc = (): Node => done(docFrom(SAMPLE_TABLE), { op: "insert", at: { root: true }, side: "end", content: { text: "" } }).doc;
