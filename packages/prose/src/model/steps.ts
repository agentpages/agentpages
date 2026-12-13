import type { Node } from "prosemirror-model";
import type { StepMap } from "prosemirror-transform";
import type * as Y from "yjs";
import { differenceOf } from "./between.js";
import { piecesOf } from "./pieces.js";
import { around, hunksOf, rangesOf, type Replaced, touchedIn } from "./stays.js";
import { type TableChange, tableWrites } from "./tables/written.js";
import { sizeIn, type Token, tokensOf } from "./tokens.js";
import { hunksWritten } from "./writes.js";
import type { TextWrite } from "./writing.js";

/** A step: the document before it and after it, which positions it replaced, and where what it moves is noted. */
export interface Stepped extends Pick<TableChange, "moves" | "most"> {
  was: Node;
  now: Node;
  map: StepMap;
}

/** Whether a block has a marker that it had not: one whose letters no marker ended gets it with its id, and no position moves. */
const isMarked = ([was, now]: [readonly Token[], readonly Token[]]): boolean => sizeIn(was) !== sizeIn(now);

/**
 * What writes into the text what a step changed. Whatever the step left where it was stays what it was to Yjs, and of
 * what it replaced so does all that its replacement starts or ends with. A table may change in many places at once.
 */
export const stepWrites = (text: Y.Text, step: Stepped): TextWrite[] => {
  const [difference, ranges] = [differenceOf(step.was.content, step.now.content), rangesOf(step.map)];
  if (difference === null) return [];
  const { start, was, now } = difference;
  const differs = { was: [start, was], now: [start, now] } satisfies Replaced;
  const { at, blocks } = touchedIn([step.was, step.now], ranges.reduce(around, differs));
  const table = tableWrites(text, { at, was: piecesOf(blocks[0].nodes), now: piecesOf(blocks[1].nodes), moves: step.moves, most: step.most });
  if (table !== null) return table;
  const tokens: [Token[], Token[]] = [tokensOf(blocks[0].nodes), tokensOf(blocks[1].nodes)];
  return hunksWritten(text, { at, was: tokens[0], now: tokens[1], hunks: hunksOf(isMarked(tokens) && ranges.length === 0 ? [differs] : ranges, [blocks, tokens]) });
};
