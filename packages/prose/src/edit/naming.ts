import { Fragment, type Node } from "prosemirror-model";
import { identified, namingIn, type Random } from "../model/ids.js";
import type { OpChange } from "./change.js";

/** The changes of every op, and random numbers to name blocks with. */
export interface Changing {
  changes: readonly OpChange[];
  random: Random;
}

/** Changes whose new blocks have ids before they are written, so that nothing is written twice. */
export const identifiedIn = (doc: Node, { changes, random }: Changing): OpChange[] => {
  const naming = namingIn(doc, random);
  const withIds = (content: Fragment): Fragment => Fragment.from(content.content.map((node) => identified(node, naming)));
  return changes.map((change) => ({ ...change, splices: change.splices.map(({ content, ...range }) => ({ ...range, content: withIds(content) })) }));
};
