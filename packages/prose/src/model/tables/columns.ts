import type { Node } from "prosemirror-model";
import type * as Y from "yjs";
import { markerAt, setAttrs } from "../flat.js";
import { comeNoted, goneNoted } from "../moves.js";
import { withAttrs } from "../places.js";
import { type Token, tokensIn } from "../tokens.js";
import { inserted, removed } from "../writes.js";
import { asWhole, BARE, puttingNothing, type TextWrite } from "../writing.js";
import type { PieceChange } from "../written.js";
import { type Cell, cellsIn, hasOnlyCells, stagesOf } from "./cells.js";

/** A cell that also is in the rows further down, whose own cells are not there. */
const reaching = ({ node, below }: Cell): Node => withAttrs(node, { rowspan: below + 1 });

const reachingTokens = (cell: Cell): Token[] => [{ node: reaching(cell) }, ...tokensIn(cell.pieces.slice(1))];

/** What makes the cell above one that comes or goes as many rows high as it then is. */
const aboveSet = (text: Y.Text, [start, { above }, isThere]: [number, Cell, boolean]): TextWrite[] => {
  if (above === undefined) return [];
  const [alone, high] = [above.node, reaching(above)];
  return [{ bytes: 2 * BARE, act: puttingNothing(() => { markerAt(text, start + above.at).forEach((marker) => { setAttrs(marker, isThere ? [high, alone] : [alone, high]); }); }) }];
};

/** What puts in a cell that is also in the rows further down. */
const cellPut = (text: Y.Text, [start, cell]: [number, Cell]): TextWrite[] => inserted(text, [start + cell.at, reachingTokens(cell)]).concat(aboveSet(text, [start, cell, true]));

/** What takes out a cell that is also in the rows further down. */
const cellTaken = (text: Y.Text, [start, cell]: [number, Cell]): TextWrite[] => removed(text, [start + cell.at, tokensIn(cell.pieces)]).concat(aboveSet(text, [start, cell, false]));

/**
 * What puts whole columns into a table or takes them out, row by row, or null when that is not all that changed. While a
 * row has no cell of its own, the one above is in it too, so that the table is whole at every step.
 */
export const columnWrites = (text: Y.Text, { at: start, was, now, moves }: PieceChange): TextWrite[] | null => {
  if (hasOnlyCells(now, was)) {
    const cells = cellsIn(now, was);
    const writes = stagesOf(cells).map((stage) => stage.flatMap((cell) => cellPut(text, [start, cell])));
    return [...writes.flatMap(asWhole), ...cells.map(({ at, pieces }) => comeNoted(text, [start + at, pieces, moves]))];
  }
  if (!hasOnlyCells(was, now)) return null;
  const cells = cellsIn(was, now);
  const writes = stagesOf(cells).toReversed().map((stage) => stage.toReversed().flatMap((cell) => cellTaken(text, [start, cell])));
  return [...cells.map(({ at, pieces }) => goneNoted(text, [start + at, pieces, moves])), ...writes.flatMap(asWhole)];
};
