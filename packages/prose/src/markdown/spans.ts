import type { PhrasingContent } from "mdast";
import type { Mark, Node } from "prosemirror-model";
import { lettersOf, runOf } from "../model/places.js";
import { schema } from "../model/schema.js";

const isCode = (node: Node): boolean => schema.marks.code.isInSet(node.marks) !== undefined;

const isBlank = (node: Node): boolean => !isCode(node) && node.textContent.trim() === "";

/** A text, with its line breaks and the spaces at its ends apart from its words. */
const piecesOf = (node: Node): Node[] =>
  isCode(node)
    ? [node]
    : node.textContent.split(/([^\S\n]*\n[^\S\n]*|^[^\S\n]+|[^\S\n]+$)/u).flatMap((piece) => lettersOf(piece, node.marks));

const blanksAfter = (nodes: readonly Node[]): number => runOf(nodes.toReversed(), isBlank).length;

const blanksBefore = (nodes: readonly Node[]): number => runOf(nodes, isBlank).length;

const trimmed = (nodes: readonly Node[]): Node[] => nodes.slice(blanksBefore(nodes), nodes.length - blanksAfter(nodes));

const leafOf = (node: Node): PhrasingContent => {
  if (isCode(node)) return { type: "inlineCode", value: node.textContent.replaceAll("\n", " ") };
  return node.textContent.includes("\n") ? { type: "break" } : { type: "text", value: node.textContent };
};

const wrapped = (mark: Mark, children: PhrasingContent[]): PhrasingContent[] => {
  switch (mark.type) {
    case schema.marks.link:
      return [{ type: "link", url: String(mark.attrs.href), children }];
    case schema.marks.bold:
      return [{ type: "strong", children }];
    case schema.marks.italic:
      return [{ type: "emphasis", children }];
    default:
      return [{ type: "delete", children }];
  }
};

const runWith = (mark: Mark, nodes: readonly Node[]): Node[] => runOf(nodes, (node) => mark.isInSet(node.marks));

const NONE: Mark | undefined = undefined;

/** Of the marks of the first node that are not open yet, the one that closes last. */
const nextMark = (nodes: readonly Node[], open: readonly Mark[]): Mark | undefined =>
  nodes
    .slice(0, 1)
    .flatMap(({ marks }) => marks.filter((mark) => mark.type !== schema.marks.code && !mark.isInSet(open)))
    .reduce<Mark | undefined>((best, mark) => (best !== undefined && runWith(best, nodes).length >= runWith(mark, nodes).length ? best : mark), NONE);

/** A mark, without the blanks at its ends: Markdown has no bold space. */
const spanFor = (mark: Mark, { run, open }: { run: readonly Node[]; open: readonly Mark[] }): PhrasingContent[] => {
  const inside = [...open, mark];
  const words = trimmed(run);
  const start = blanksBefore(run);
  return [
    ...spansFrom(run.slice(0, start), inside),
    ...(words.length === 0 ? [] : wrapped(mark, spansFrom(words, inside))),
    ...spansFrom(run.slice(start + words.length), inside),
  ];
};

const spansFrom = (nodes: readonly Node[], open: readonly Mark[]): PhrasingContent[] => {
  const mark = nextMark(nodes, open);
  const run = mark === undefined ? nodes.slice(0, 1) : runWith(mark, nodes);
  const spans = mark === undefined ? run.map(leafOf) : spanFor(mark, { run, open });
  return run.length === 0 ? [] : [...spans, ...spansFrom(nodes.slice(run.length), open)];
};

/** The words of a block of text as Markdown has them. */
export const spansIn = (node: Node): PhrasingContent[] => spansFrom(trimmed(node.children.flatMap(piecesOf)), []);
