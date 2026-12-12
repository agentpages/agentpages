import type { Node } from "prosemirror-model";
import type { StepMap } from "prosemirror-transform";
import type * as Y from "yjs";
import { differenceOf } from "./between.js";
import type { Moves } from "./moves.js";
import { around, hunksOf, rangesOf, touchedIn } from "./stays.js";
import { tableWrites } from "./tables/written.js";
import { type Token, tokensOf } from "./tokens.js";
import { hunksWritten } from "./writes.js";
import type { TextWrite } from "./writing.js";

/** A step: the document before it and after it, which positions it replaced, and where what it moves is noted. */
export interface Stepped {
  was: Node;
  now: Node;
  map: StepMap;
  moves: Moves;
  /** The most bytes that one change is to take. */
  most: number;
}

/**
 * What writes into the text what a step changed. Whatever the step left where it was stays what it was to Yjs, and of
 * what it replaced so does all that its replacement starts or ends with. A table may change in many places at once.
 */
export const stepWrites = (text: Y.Text, step: Stepped): TextWrite[] => {
  const [difference, ranges] = [differenceOf(step.was.content, step.now.content), rangesOf(step.map)];
  if (difference === null) return [];
  const { start, was, now } = difference;
  const { at, blocks } = touchedIn([step.was, step.now], ranges.reduce(around, { was: [start, was], now: [start, now] }));
  const table = tableWrites(text, { at, blocks: [blocks[0].nodes, blocks[1].nodes], moves: step.moves, most: step.most });
  if (table !== null) return table;
  const tokens: [Token[], Token[]] = [tokensOf(blocks[0].nodes), tokensOf(blocks[1].nodes)];
  return hunksWritten(text, { at, was: tokens[0], now: tokens[1], hunks: hunksOf(ranges, [blocks, tokens]) });
};
