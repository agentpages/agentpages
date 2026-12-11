import type { Node } from "prosemirror-model";
import { schema } from "../model/schema.js";
import { applied } from "./apply.js";
import type { OpChange, LetterRange } from "./change.js";

const stylesIn = (doc: Node, { from, to }: LetterRange): Set<string> => {
  const styles = new Set<string>();
  doc.nodesBetween(from, to, (node) => {
    for (const { type, attrs } of node.marks) if (type !== schema.marks.footnote) styles.add(typeof attrs.href === "string" ? `the link to ${attrs.href}` : type.name);
  });
  return styles;
};

/** The styles that were in what a change replaces, and are not in what it puts there. */
export const lossesOf = (doc: Node, change: OpChange): string[] => {
  const edit = applied(doc, [change]);
  const kept = new Set(change.reach.flatMap(({ from, to }) => [...stylesIn(edit.doc, { from: edit.mapping.map(from), to: edit.mapping.map(to) })]));
  const lost = change.reach.flatMap((range) => [...stylesIn(doc, range)]).filter((style) => !kept.has(style));
  return lost.length === 0 ? [] : [`This dropped ${lost.join(", ")}. \`text\` keeps the style of words it changes.`];
};
