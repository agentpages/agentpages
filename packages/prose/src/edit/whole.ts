import { Fragment, type Node } from "prosemirror-model";
import type { Transform } from "prosemirror-transform";
import { identified, namingIn, type Random, repairIds } from "../model/ids.js";
import { applied } from "./apply.js";
import type { OpChange } from "./change.js";
import { namedCells } from "./tables/repair.js";

interface Changing {
  changes: readonly OpChange[];
  random: Random;
}

/** Changes whose new blocks have ids before they are written, so that nothing is written twice. */
const identifiedIn = (doc: Node, { changes, random }: Changing): OpChange[] => {
  const naming = namingIn(doc, random);
  const withIds = (content: Fragment): Fragment => Fragment.from(content.content.map((node) => identified(node, naming)));
  return changes.map((change) => ({ ...change, splices: change.splices.map(({ content, ...range }) => ({ ...range, content: withIds(content) })) }));
};

/** Applies the changes of every op. Each block and cell of the result has an id of its own. */
export const changedBy = (doc: Node, { changes, random }: Changing): Transform => {
  const transform = applied(doc, identifiedIn(doc, { changes, random }));
  namedCells(transform, random);
  repairIds(transform, random);
  return transform;
};
