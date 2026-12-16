import type { BlockContent, FootnoteDefinition, Heading, ListItem, Paragraph, PhrasingContent } from "mdast";
import { Fragment, type Node } from "prosemirror-model";
import { depthOf, idOf, isAtom, isFootnote, isHolder, isKind, isTable, lettersOf, withAttrs } from "../model/places.js";
import { FILE } from "../model/schema.js";
import { oneLine } from "../model/text.js";
import { print } from "./dialect.js";
import { LINES } from "./escapes.js";
import { plainWords } from "./plain.js";
import { atomText, spansIn as styledIn } from "./spans.js";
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

/** The words of a block, which the printer need not look at when they are plain. */
const spansIn = (node: Node): PhrasingContent[] => {
  const words = plainWords(node);
  return words === undefined ? styledIn(node) : [{ type: "html", value: words }];
};

const entriesOf = (nodes: readonly Node[]): Entry[] => {
  const entries: Entry[] = [];
  for (const node of nodes) {
    const last = entries.at(-1);
    if (last !== undefined && isHolder(last.node) && depthOf(node) > depthOf(last.node)) last.held.push(node);
    else entries.push({ node, held: [] });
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

/** The words of a block, without the blocks around it. */
const wordsOf = (node: Node): string => plainWords(node) ?? print({ type: "paragraph", children: spansIn(node) }, LINES);

/** What is hidden comes between the tags of a toggle. */
const toggleOf = ({ node, held }: Entry): Content[] => {
  const start = `<details><summary>${wordsOf(inOneLine(node))}</summary>`;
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
  return { type: "code", lang: lang ?? null, meta: meta.join(" "), value: node.textBetween(0, node.content.size, undefined, atomText) };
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
  if (isTable(node)) return [{ type: "html", value: tableLines(node, wordsOf) }];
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

/** Blocks as Markdown, through the tree of it. */
export const printed = (blocks: readonly Node[]): string => print({ type: "root", children: flow(blocks) }, LINES);
