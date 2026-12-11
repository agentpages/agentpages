import type { BlockContent, Heading, List, ListItem, Nodes, Paragraph, Parents, PhrasingContent } from "mdast";
import { defaultHandlers, type Info, type State } from "mdast-util-to-markdown";
import { Fragment, type Node } from "prosemirror-model";
import { depthOf, isHolder, isItem, isKind, lettersOf, runOf } from "../model/places.js";
import { schema } from "../model/schema.js";
import { oneLine } from "../model/text.js";
import { print, type Printer } from "./dialect.js";
import { parseMarkdown } from "./parse.js";
import { spansIn } from "./spans.js";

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

const isOneWith = (head: Node, node: Node): boolean => head.attrs.kind === node.attrs.kind && isHolder(node) && node.attrs.start === null;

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
  { type: "html", value: (isChecked === true ? "[x] " : "[ ] ").slice(0, words.length === 0 ? -1 : 4) },
  ...words,
];

/** Whether a list can come right after a line of text and still be a list. */
const interrupts = (list: List): boolean => list.start === 1 && list.children.slice(0, 1).every((item) => item.children.length > 0);

/** Whether an item can be written without blank lines. */
const isTight = (children: readonly BlockContent[]): boolean =>
  children.length < 2 ||
  (/^paragraph(?: list)+$/u.test(children.map(({ type }) => type).join(" ")) && children.every((child) => child.type !== "list" || interrupts(child)));

const itemOf = ({ node, held }: Entry): ListItem => {
  const words = spansIn(node);
  const children = [...paragraphsOf(isKind(node, "check") ? boxed(words, node.attrs.checked) : words), ...flow(held)];
  return { type: "listItem", spread: !isTight(children), children };
};

const codeOf = (node: Node): BlockContent => {
  const [lang, ...meta] = oneLine(String(node.attrs.language)).split(" ");
  return { type: "code", lang: lang ?? null, meta: meta.join(" "), value: node.textContent };
};

/** A heading is one line. */
const headingOf = (node: Node): Heading[] => {
  const line = node.children.flatMap(({ textContent, marks }) => lettersOf(textContent.replaceAll("\n", " "), marks));
  const heading = (depth: Heading["depth"]): Heading => ({ type: "heading", depth, children: spansIn(node.copy(Fragment.from(line))) });
  return ([1, 2, 3, 4, 5, 6] as const).filter((level) => level === node.attrs.level).map(heading);
};

const blockOf = (node: Node): BlockContent[] => {
  if (node.type === schema.nodes.divider) return [{ type: "thematicBreak" }];
  if (node.type === schema.nodes.pending) {
    const intent = oneLine(String(node.attrs.intent));
    return [{ type: "leafDirective", name: "pending", children: intent === "" ? [] : [{ type: "text", value: intent }] }];
  }
  if (isKind(node, "code")) return [codeOf(node)];
  return isKind(node, "heading") ? headingOf(node) : paragraphsOf(spansIn(node));
};

const groupOf = ({ head, entries }: Group): BlockContent[] => {
  if (isItem(head)) {
    return [{ type: "list", ordered: isKind(head, "ordered"), start: Number(head.attrs.start ?? 1), spread: false, children: entries.map(itemOf) }];
  }
  if (!isHolder(head)) return blockOf(head);
  return [{ type: "blockquote", children: entries.flatMap(({ node, held }) => [...paragraphsOf(spansIn(node)), ...flow(held)]) }];
};

const isNothing = (node: Node): boolean => isKind(node, "paragraph") && spansIn(node).length === 0;

const flow = (nodes: readonly Node[]): BlockContent[] => groupsOf(entriesOf(nodes.filter((node) => !isNothing(node)))).flatMap(groupOf);

type Around = [parent: Parents | undefined, state: State, info: Info];

const readAsItem = (markdown: string): Fragment => Fragment.from(parseMarkdown(`- ${markdown.replaceAll("\n", "\n  ")}`).blocks);

const TEXT_AS_IT_IS: Record<string, Printer> = { text: ({ value }) => String(value) };

/** Escapes only what would not be read back as it is. */
const plainest =
  <T extends Nodes>(escaping: (...all: [T, ...Around]) => string) =>
  (...all: [T, ...Around]): string => {
    const safe = escaping(...all);
    const plain = print(all[0], TEXT_AS_IT_IS);
    return readAsItem(plain).eq(readAsItem(safe)) ? plain : safe;
  };

const PRINTERS: Record<string, Printer> = {
  paragraph: plainest(defaultHandlers.paragraph),
  heading: plainest(defaultHandlers.heading),
};

/** Blocks as Markdown. */
export const printMarkdown = (blocks: readonly Node[]): string => print({ type: "root", children: flow(blocks) }, PRINTERS);
