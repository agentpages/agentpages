import type { Node } from "prosemirror-model";
import { applied } from "./apply.js";
import type { Change, Range } from "./change.js";

const stylesIn = (doc: Node, { from, to }: Range): Set<string> => {
  const styles = new Set<string>();
  doc.nodesBetween(from, to, (node) => {
    for (const { type, attrs } of node.marks) styles.add(typeof attrs.href === "string" ? `the link to ${attrs.href}` : type.name);
  });
  return styles;
};

/** The styles that were in what a change replaces, and are not in what it puts there. */
export const lossesOf = (doc: Node, change: Change): string[] => {
  const edit = applied(doc, [change]);
  const kept = new Set(change.reach.flatMap(({ from, to }) => [...stylesIn(edit.doc, { from: edit.mapping.map(from, -1), to: edit.mapping.map(to, 1) })]));
  const lost = change.reach.flatMap((range) => [...stylesIn(doc, range)]).filter((style) => !kept.has(style));
  return lost.length === 0 ? [] : [`This dropped ${lost.join(", ")}. \`text\` keeps the style of words it changes.`];
};
