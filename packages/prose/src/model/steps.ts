import type { Node } from "prosemirror-model";
import type { StepMap } from "prosemirror-transform";
import type * as Y from "yjs";
import { comeNoted, goneNoted } from "./moves.js";
import { type Piece, piecesOf } from "./pieces.js";
import { around, differsIn, hunksOf, rangesOf, touchedIn } from "./stays.js";
import { type TableChange, tableWrites } from "./tables/written.js";
import { sizeIn, type Token, tokensOf } from "./tokens.js";
import { hunksWritten } from "./hunks.js";
import type { TextWrite } from "./writing.js";

/** A step: the document before it and after it, which positions it replaced, and where what it moves is noted. */
export interface Stepped extends Pick<TableChange, "moves" | "most"> {
  was: Node;
  now: Node;
  map: StepMap;
}

/** Whether a block has a marker that it had not: one whose letters no marker ended gets it with its id, and no position moves. */
const isMarked = ([was, now]: [readonly Token[], readonly Token[]]): boolean => sizeIn(was) !== sizeIn(now);

/** Whether pieces come, go or get another name. One of them may be moved, and go or come in another step. */
const areOthers = ([was, now]: [readonly Piece[], readonly Piece[]]): boolean => was.length !== now.length || was.some(({ key }, at) => key !== now[at]?.key);
/**
 * What writes into the text what a step changed. Whatever the step left where it was stays what it was to Yjs, and of
 * what it replaced so does all that its replacement starts or ends with. A table may change in many places at once.
 */
export const stepWrites = (text: Y.Text, step: Stepped): TextWrite[] => {
  const [differs, ranges] = [differsIn([step.was, step.now]), rangesOf(step.map)];
  if (differs === null) return [];
  const { at, blocks } = touchedIn([step.was, step.now], ranges.reduce(around, differs));
  const pieces: [Piece[], Piece[]] = [piecesOf(blocks[0].nodes), piecesOf(blocks[1].nodes)];
  const table = tableWrites(text, { at, was: pieces[0], now: pieces[1], moves: step.moves, most: step.most });
  if (table !== null) return table;
  const tokens: [Token[], Token[]] = [tokensOf(blocks[0].nodes), tokensOf(blocks[1].nodes)];
  const hunks = hunksOf(isMarked(tokens) && ranges.length === 0 ? [differs] : ranges, [blocks, tokens]);
  const writes = hunksWritten(text, { at, was: tokens[0], now: tokens[1], hunks, remade: step.moves.remade });
  return areOthers(pieces) ? [goneNoted(text, [at, pieces[0], step.moves]), ...writes, comeNoted(text, [at, pieces[1], step.moves])] : writes;
};
