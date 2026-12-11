import type { PhrasingContent } from "mdast";
import { Mark, type Node } from "prosemirror-model";
import { atomOf, isAtomMark, lettersOf, runOf } from "../model/places.js";
import { schema } from "../model/schema.js";
import { chipToken } from "./chips.js";
import { tagged } from "./tags.js";

const isCode = (node: Node): boolean => schema.marks.code.isInSet(node.marks) !== undefined;

const isBlank = (node: Node): boolean => !isCode(node) && node.textContent.trim() === "";

/** A text, with every space and line break apart from its words. */
const piecesOf = (node: Node): Node[] => (isCode(node) ? [node] : node.textContent.split(/(\s)/u).flatMap((piece) => lettersOf(piece, node.marks)));

const isBreak = (node: Node): boolean => isBlank(node) && node.textContent === "\n";

/** Without the blanks that come first in a line, and with no blank in a style that the words before it are not in. */
const settled = (nodes: readonly Node[]): Node[] => {
  const all: Node[] = [];
  for (const node of nodes) {
    const before = all.slice(-1);
    if (!isBlank(node)) all.push(node);
    else if (!before.every((one) => isBreak(one) && !isBreak(node))) all.push(node.mark(before.flatMap(({ marks }) => marks.filter((mark) => mark.isInSet(node.marks)))));
  }
  return all;
};

/** Without blanks at either end of a line. */
const tidy = (nodes: readonly Node[]): Node[] => settled(settled(nodes).toReversed()).toReversed();

const atomText = (atom: Mark): string => (atom.type === schema.marks.footnote ? `[^${String(atom.attrs.note)}]` : chipToken(atom));

const leafOf = (node: Node): PhrasingContent => {
  const atom = atomOf(node);
  if (atom !== undefined) return { type: "html", value: Array.from(node.textContent, () => atomText(atom)).join("") };
  if (isCode(node)) return { type: "inlineCode", value: node.textContent.replaceAll("\n", " ") };
  return isBreak(node) ? { type: "break" } : { type: "text", value: node.textContent };
};

const wrapped = (mark: Mark, children: PhrasingContent[]): PhrasingContent[] => {
  switch (mark.type) {
    case schema.marks.link:
      return [{ type: "link", url: String(mark.attrs.href), children }];
    case schema.marks.bold:
      return [{ type: "strong", children }];
    case schema.marks.italic:
      return [{ type: "emphasis", children }];
    case schema.marks.strike:
      return [{ type: "delete", children }];
    default:
      return tagged(mark, children);
  }
};

const runWith = (mark: Mark, nodes: readonly Node[]): Node[] => runOf(nodes, (node) => mark.isInSet(node.marks));

const NONE: Mark | undefined = undefined;

/** Of the marks of the first node that are not open yet, the one that closes last. */
const nextMark = (nodes: readonly Node[], open: readonly Mark[]): Mark | undefined =>
  nodes
    .slice(0, 1)
    .flatMap(({ marks }) => marks.filter((mark) => mark.type !== schema.marks.code && !isAtomMark(mark) && !mark.isInSet(open)))
    .reduce<Mark | undefined>((best, mark) => (best !== undefined && runWith(best, nodes).length >= runWith(mark, nodes).length ? best : mark), NONE);

const spansFrom = (nodes: readonly Node[], open: readonly Mark[]): PhrasingContent[] => {
  const mark = nextMark(nodes, open);
  const run = mark === undefined ? nodes.slice(0, 1) : runWith(mark, nodes);
  const spans = mark === undefined ? run.map(leafOf) : wrapped(mark, spansFrom(run, [...open, mark]));
  return run.length === 0 ? [] : [...spans, ...spansFrom(nodes.slice(run.length), open)];
};

/** The words of a block of text as Markdown has them, which has no bold space. */
export const spansIn = (node: Node): PhrasingContent[] => spansFrom(tidy(node.children.flatMap(piecesOf)), Mark.none);
