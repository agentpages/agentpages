import type { BlockContent, FootnoteDefinition, Heading, Image, Link, ListItem, Nodes, Paragraph, Parents, PhrasingContent } from "mdast";
import { defaultHandlers, type Info, type State } from "mdast-util-to-markdown";
import { Fragment, type Node } from "prosemirror-model";
import { depthOf, idOf, isAtom, isFootnote, isHolder, isKind, isTable, lettersOf, runOf, withAttrs } from "../model/places.js";
import { FILE } from "../model/schema.js";
import { oneLine } from "../model/text.js";
import { print, type Printer } from "./dialect.js";
import { parseMarkdown, type Written } from "./parse.js";
import { numberOf, spansIn } from "./spans.js";
import { tableLines } from "./tables.js";

type Content = BlockContent | FootnoteDefinition;

/** A block and the blocks in it. */
interface Entry {
  node: Node;
  held: Node[];
}

/** The items of one list, the paragraphs of one quote, or one other block. */
interface Group {
  head: Node;
  entries: Entry[];
}

const entriesOf = (nodes: readonly Node[]): Entry[] => {
  const entries: Entry[] = [];
  let covered = 0;
  for (const [at, node] of nodes.entries()) {
    if (at >= covered) {
      const held = isHolder(node) ? runOf(nodes.slice(at + 1), (other) => depthOf(other) > depthOf(node)) : [];
      entries.push({ node, held });
      covered = at + 1 + held.length;
    }
  }
  return entries;
};

/** The number of the first item of a list, or null for an item that goes on with one. */
const startOf = (node: Node): unknown => (isKind(node, "ordered") ? node.attrs.start : null);

const isOneWith = (head: Node, node: Node): boolean => head.attrs.kind === node.attrs.kind && isHolder(node) && startOf(node) === null;

const groupsOf = (entries: readonly Entry[]): Group[] => {
  const groups: Group[] = [];
  for (const entry of entries) {
    const group = groups.at(-1);
    if (group !== undefined && isOneWith(group.head, entry.node)) group.entries.push(entry);
    else groups.push({ head: entry.node, entries: [entry] });
  }
  return groups;
};

const paragraphsOf = (children: PhrasingContent[]): Paragraph[] => (children.length === 0 ? [] : [{ type: "paragraph", children }]);

const boxed = (words: PhrasingContent[], isChecked: unknown): PhrasingContent[] => [
  { type: "html", value: isChecked === true ? "[x] " : "[ ] " },
  ...words,
];

/** Whether what is in an item can come right after its text and still be what it is. */
const isTight = ([, ...more]: readonly Content[]): boolean =>
  more.every((child) => child.type === "list" && child.children.every(({ children: [start] }) => start?.type !== "list"));

const itemOf = ({ node, held }: Entry): ListItem => {
  const words = spansIn(node);
  const children = [...paragraphsOf(isKind(node, "check") ? boxed(words, node.attrs.checked) : words), ...flow(held)];
  return { type: "listItem", spread: !isTight(children), children };
};

/** Words on one line, as Markdown. */
const lineOf = (node: Node): string => print({ type: "paragraph", children: spansIn(inOneLine(node)) }, PRINTERS);

/** What is hidden comes between the tags of a toggle. */
const toggleOf = ({ node, held }: Entry): Content[] => {
  const start = `<details><summary>${lineOf(node)}</summary>`;
  if (held.length === 0) return [{ type: "html", value: `${start}</details>` }];
  return [{ type: "html", value: start }, ...flow(held), { type: "html", value: "</details>" }];
};

const noteOf = ({ node, held }: Entry): FootnoteDefinition => ({
  type: "footnoteDefinition",
  identifier: idOf(node),
  label: idOf(node),
  children: [...paragraphsOf(spansIn(node)), ...flow(held)],
});

const codeOf = (node: Node): BlockContent => {
  const [lang, ...meta] = oneLine(String(node.attrs.language)).split(" ");
  return { type: "code", lang: lang ?? null, meta: meta.join(" "), value: node.textBetween(0, node.content.size, "", numberOf) };
};

/** A heading or the words of a toggle are one line. */
const inOneLine = (node: Node): Node => node.copy(Fragment.from(node.children.flatMap((words) => (isAtom(words) ? [words] : lettersOf(words.textContent.replaceAll("\n", " "), words.marks)))));

const headingOf = (node: Node): Heading[] => {
  const heading = (depth: Heading["depth"]): Heading => ({ type: "heading", depth, children: spansIn(inOneLine(node)) });
  return ([1, 2, 3, 4, 5, 6] as const).filter((level) => level === node.attrs.level).map(heading);
};

/** Text between brackets, which is not read as Markdown. */
const labelOf = (text: string): PhrasingContent[] => [{ type: "html", value: text.replaceAll("[", "(").replaceAll("]", ")").replaceAll("\\", "/") }];

const pictureOf = ({ attrs }: Node): Paragraph => {
  const caption = String(attrs.caption);
  return { type: "paragraph", children: [{ type: "image", url: `${FILE}${String(attrs.file)}`, alt: String(attrs.alt), title: caption === "" ? null : caption }] };
};

const LEAVES: Partial<Record<string, (node: Node) => BlockContent>> = {
  divider: () => ({ type: "thematicBreak" }),
  contents: () => ({ type: "leafDirective", name: "toc", children: [] }),
  pending: (node) => ({ type: "leafDirective", name: "pending", children: labelOf(oneLine(String(node.attrs.intent))) }),
  picture: pictureOf,
  embed: (node) => ({ type: "leafDirective", name: "page", attributes: { url: String(node.attrs.url) }, children: [] }),
};

const blockOf = (node: Node): BlockContent[] => {
  const leaf = LEAVES[node.type.name];
  if (leaf !== undefined) return [leaf(node)];
  if (isTable(node)) return [{ type: "html", value: tableLines(node, (text) => print({ type: "paragraph", children: spansIn(text) }, PRINTERS)) }];
  if (isKind(node, "code")) return [codeOf(node)];
  return isKind(node, "heading") ? headingOf(node) : paragraphsOf(spansIn(node));
};

const groupOf = ({ head, entries }: Group): Content[] => {
  if (isKind(head, "bullet", "ordered", "check")) {
    return [{ type: "list", ordered: isKind(head, "ordered"), start: Number(startOf(head) ?? 1), spread: false, children: entries.map(itemOf) }];
  }
  if (isKind(head, "toggle")) return entries.flatMap(toggleOf);
  if (isFootnote(head)) return entries.map(noteOf);
  if (!isHolder(head)) return blockOf(head);
  return [{ type: "blockquote", children: flow(entries.flatMap(({ node, held }) => [withAttrs(node, { kind: "paragraph" }), ...held])) }];
};

const isNothing = (node: Node): boolean => isKind(node, "paragraph") && spansIn(node).length === 0;

const flow = (nodes: readonly Node[]): Content[] => groupsOf(entriesOf(nodes.filter((node) => !isNothing(node)))).flatMap(groupOf);

type Around = [parent: Parents | undefined, state: State, info: Info];

/** Reads Markdown as items of both sorts of list, which is where most of it can be something else. */
const readAsItems = (markdown: string): Written => parseMarkdown(["- ", "* "].map((bullet) => bullet + markdown.replaceAll("\n", "\n  ")).join("\n\n"));

const isSame = (one: Written, other: Written): boolean =>
  one.notices.length === 0 && Fragment.from(one.blocks).eq(Fragment.from(other.blocks));

/** An address is a link even when it is not written as one. */
const plainLink = (...[node, parent, state, info]: [Link, ...Around]): string => defaultHandlers.link(node, parent, state, info).replace(/\[(.*)\]\((?:mailto\\:)?\1\)/u, "$1");

/** A picture, with only what would end its parts escaped. */
const imagePrinted = ({ alt, url, title }: Image): string => {
  const caption = title === null || title === undefined || title === "" ? "" : ` "${title.replaceAll(/["\\]/gu, String.raw`\$&`)}"`;
  return `![${(alt ?? "").replaceAll(/[[\]\\]/gu, String.raw`\$&`)}](${url}${caption})`;
};

const AS_IT_IS: Record<string, Printer> = { text: ({ value }) => String(value), link: plainLink, image: imagePrinted };

/** Escapes only what would not be read back as it is. */
const plainest =
  <T extends Nodes>(escaping: (...all: [T, ...Around]) => string) =>
  (...[node, parent, state, info]: [T, ...Around]): string => {
    const safe = escaping(node, parent, state, info);
    const plain = print(node, AS_IT_IS);
    return isSame(readAsItems(plain), readAsItems(safe)) ? plain : safe;
  };

const PRINTERS: Record<string, Printer> = {
  image: imagePrinted,
  paragraph: plainest(defaultHandlers.paragraph),
  heading: plainest(defaultHandlers.heading),
};

/** Blocks as Markdown, through the tree of it. */
export const printed = (blocks: readonly Node[]): string => print({ type: "root", children: flow(blocks) }, PRINTERS);
