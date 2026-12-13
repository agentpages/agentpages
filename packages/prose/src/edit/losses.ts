import type { DocOp } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { blocksOf, isTable } from "../model/places.js";
import { lookLines } from "../read/tables.js";
import { leftBehind } from "./alone.js";
import { applied } from "./apply.js";
import type { OpChange, LetterRange } from "./change.js";

const stylesIn = (doc: Node, { from, to }: LetterRange): Set<string> => {
  const styles = new Set<string>();
  doc.nodesBetween(from, to, (node) => {
    for (const { type, attrs } of node.marks) styles.add(typeof attrs.href === "string" ? `the link to ${attrs.href}` : type.name);
  });
  return styles;
};

const tablesIn = (doc: Node, ranges: readonly LetterRange[]): Node[] =>
  blocksOf(doc)
    .filter(({ node, pos }) => isTable(node) && ranges.some(({ from, to }) => pos >= from && pos < to))
    .map(({ node }) => node);

/** What Markdown cannot say of the tables that a change writes anew, and that they lost. */
const looksLost = (doc: Node, { now, ranges }: { now: Node; ranges: readonly LetterRange[] }): string[] => {
  const after = new Map(now.children.filter(isTable).map((table) => [table.attrs.id, new Set(lookLines(table))]));
  const lost = tablesIn(doc, ranges).flatMap((table) => lookLines(table).filter((look) => after.get(table.attrs.id)?.has(look) === false));
  return lost.length === 0 ? [] : [`This dropped ${lost.join(", ")}: a pipe table cannot say them. Set them again with \`set\`.`];
};

/** The styles that were in what a change replaces, and are not in what it puts there; and what tables lost. */
const wordsLost = (doc: Node, change: OpChange): string[] => {
  const edit = applied(doc, [change]);
  const kept = new Set(change.reach.flatMap(({ from, to }) => [...stylesIn(edit.doc, { from: edit.mapping.map(from), to: edit.mapping.map(to) })]));
  const lost = change.reach.flatMap((range) => [...stylesIn(doc, range)]).filter((style) => !kept.has(style));
  const styles = lost.length === 0 ? [] : [`This dropped ${lost.join(", ")}. \`text\` keeps the style of words it changes.`];
  return [...styles, ...looksLost(doc, { now: edit.doc, ranges: change.reach })];
};

/** What an op takes away, or leaves behind, that its writer may not expect. */
export const lossesOf = (doc: Node, { op, change }: { op: DocOp; change: OpChange }): string[] => {
  if (op.op === "replace") return wordsLost(doc, change);
  return op.op === "delete" || op.op === "move" ? leftBehind(doc, change) : [];
};
