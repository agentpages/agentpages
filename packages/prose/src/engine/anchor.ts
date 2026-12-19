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

/** The row and the column of the cell that some places name, if they name both. */
const cellIn = ({ row, col }: DocPlaces): { row: number; col: number } | undefined => (row !== undefined && col !== undefined ? { row, col } : undefined);

/** Whether some places name one block, or one cell of it. */
const isOnePlace = (places: DocPlaces): boolean => places.blocks.length === 1 && (cellIn(places) !== undefined || (places.row ?? places.col) === undefined);

/** The one block or cell that a comment is on. */
const placeNamed = (doc: Node, places: DocPlaces): Commented => {
  const [blocks, cellAt] = [places.blocks, cellIn(places)];
  if (!isOnePlace(places)) throw new Refused("wrong_target", { message: "A comment is on words, or on one block or one cell: name its `row` and its `col`." });
  const block = blockNamed(blocksOf(doc), String(blocks[0]));
  const { slots } = cellAt === undefined ? { slots: [] } : cellsNamed(doc, { table: idOf(block.node), ...cellAt });
  for (const { at } of slots) return { pos: block.pos + 1 + (at ?? 0) };
  return { pos: block.pos };
};

/** What an anchor names: words an agent quotes, a block or a cell, or the letters a viewer chose. */
export const commentedAt = (yjs: Y.Doc, { doc, anchor }: { doc: Node; anchor: DocAnchor }): Commented => {
  if ("find" in anchor) return hitOf(blocksOf(doc), anchor);
  return "blocks" in anchor ? placeNamed(doc, anchor) : lettersAt(yjs, { doc, ...anchor });
};
