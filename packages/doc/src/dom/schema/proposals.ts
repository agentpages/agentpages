import { coversIn, isSuggesting } from "@agentpages/prose";
import type { Attrs, Node } from "prosemirror-model";

/** What is suggested of a block, a row or a cell as a whole, for the style sheet: `ins`, `del`, `set` and `move`. */
export const proposalsOf = (node: Node): Attrs => {
  const kinds = new Set(coversIn(node).filter(isSuggesting).map(({ kind }) => kind));
  return kinds.size === 0 ? {} : { "data-proposed": [...kinds].join(" ") };
};
