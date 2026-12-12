import { Fragment, type Node } from "prosemirror-model";
import type { Transform } from "prosemirror-transform";
import { identified, namingIn, type Random, repairIds } from "../model/ids.js";
import type { OpChange } from "./change.js";
import { namedCells } from "./tables/repair.js";

/** Changes whose new blocks have ids before they are written, so that nothing is written twice. */
export const namedIn = (doc: Node, { changes, random }: { changes: readonly OpChange[]; random: Random }): OpChange[] => {
  const naming = namingIn(doc, random);
  const named = (content: Fragment): Fragment => Fragment.from(content.content.map((node) => identified(node, naming)));
  return changes.map((change) => ({ ...change, splices: change.splices.map(({ content, ...range }) => ({ ...range, content: named(content) })) }));
};

/** Gives every block and cell that an edit left without an id, or with one that is taken, one of its own. */
export const allNamed = (transform: Transform, random: Random): void => {
  namedCells(transform, random);
  repairIds(transform, random);
};
