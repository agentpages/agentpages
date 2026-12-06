import type { Node } from "prosemirror-model";
import type { Transform } from "prosemirror-transform";
import { docOf } from "../model/blocks.js";
import { nested, parentsIn, rowsOf } from "../model/outline.js";
import { schema } from "../model/schema.js";
import { place, settle } from "../model/settle.js";
import type { DocPorts } from "./types.js";

/** What ends an edit of a document that was `before`. */
interface Ending {
  edit: Transform;
  before: Node;
}

const EMPTY_PAGE: Node = docOf([]);

/** Raises each block that the edit placed deeper than the Store takes. */
const capDepth = ({ edit, before }: Ending, maxTreeDepth: number): void => {
  const parents = parentsIn(before);
  const placed = nested(rowsOf(edit.doc)).filter(({ id, parent }) => parents.get(id) !== parent);
  place(edit, placed.map((row) => Object.assign(row, { depth: Math.min(row.depth, maxTreeDepth) })));
};

/** Makes the document one of blocks that the Store can take. An empty page has none. */
export const tidy = ({ edit, before }: Ending, { ids, random, limits }: Pick<DocPorts, "ids" | "random" | "limits">): void => {
  if (EMPTY_PAGE.eq(edit.doc)) return;
  settle(edit, { before, ids, random });
  capDepth({ edit, before }, limits.maxTreeDepth);
  settle(edit, { before, ids, random });
};

/** A document without copies of `guarded` blocks, and without the paragraph of an empty page among others. */
export const withoutCopies = (doc: Node, guarded: ReadonlySet<string>): Node => {
  const seen = new Set<string>();
  const rows = rowsOf(doc).filter(({ id, node }) => {
    const isCopy = guarded.has(id) && seen.has(id);
    seen.add(id);
    return !isCopy && EMPTY_PAGE.firstChild?.eq(node) !== true;
  });
  return rows.length === 0 ? EMPTY_PAGE : schema.node("doc", null, rows.map(({ node }) => node));
};
