import { type GridArea, areaOf, type Grid, gridOf, type GridSlot } from "@agentpages/prose";
import type { Node, ResolvedPos } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";
import { CellSelection } from "prosemirror-tables";

/** The table that the selection is in, and the cells of it that are selected. */
export interface Around {
  table: Node;
  /** The position right before the table. */
  pos: number;
  grid: Grid;
  /** The cell of the caret, or the last that is selected. */
  cell: GridSlot;
  /** The cells selected, or the one of the caret, and every cell between the ends of a selection. */
  area: GridArea;
}

const depthOfTable = ($pos: ResolvedPos): number | undefined =>
  Array.from({ length: $pos.depth }, (_, at) => $pos.depth - at).find((depth) => $pos.node(depth).type.name === "table");

const slotAt = (found: Pick<Around, "grid" | "pos">, { $pos, depth }: { $pos: ResolvedPos; depth: number }): GridSlot | undefined =>
  $pos.depth > depth ? found.grid.slots.find(({ at }) => found.pos + 1 + Number(at) === $pos.before(depth + 2)) : undefined;

/** The table around the selection, if it is in one. */
export const aroundIn = ({ selection }: Pick<EditorState, "selection">): Around | undefined => {
  const [$anchor, $head] = selection instanceof CellSelection ? [selection.$anchorCell, selection.$headCell] : [selection.$anchor, selection.$head];
  const depth = depthOfTable($head);
  if (depth === undefined) return undefined;
  const table = $head.node(depth);
  const found = { grid: gridOf(table), pos: $head.before(depth) };
  const [first, cell] = [slotAt(found, { $pos: $anchor, depth }), slotAt(found, { $pos: $head, depth })];
  if (first === undefined || cell === undefined) return undefined;
  return { table, ...found, cell, area: areaOf(found.grid, [first, cell]) };
};
