import type { DocAnchor, DocPlaces } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import type * as Y from "yjs";
import { cellsNamed } from "../edit/tables/place.js";
import { hitOf } from "../edit/target.js";
import { blockNamed } from "../read/named.js";
import { blocksOf, idOf } from "../model/places.js";
import { Refused } from "../model/refusal.js";
import type { Commented } from "../review/comment.js";
import { lettersAt } from "./letters.js";

/** The one block or cell that a comment is on. */
const placeNamed = (doc: Node, { blocks: [id = "", ...more], row, col }: DocPlaces): Commented => {
  const block = blockNamed(blocksOf(doc), id);
  if (more.length > 0 || (row === undefined) !== (col === undefined)) throw new Refused("wrong_target", { message: "A comment is on words, or on one block or one cell: name its `row` and its `col`." });
  if (row === undefined || col === undefined) return { pos: block.pos };
  const { cell } = cellsNamed(doc, { table: idOf(block.node), row, col });
  return { pos: block.pos + 1 + (cell?.at ?? 0) };
};

/** What an anchor names: words an agent quotes, a block or a cell, or the letters a viewer chose. */
export const commentedAt = (yjs: Y.Doc, { doc, anchor }: { doc: Node; anchor: DocAnchor }): Commented => {
  if ("find" in anchor) return hitOf(blocksOf(doc), anchor);
  return "blocks" in anchor ? placeNamed(doc, anchor) : lettersAt(yjs, { doc, ...anchor });
};
