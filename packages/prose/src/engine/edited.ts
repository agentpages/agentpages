import type { Node } from "prosemirror-model";
import { ReplaceStep, type Step, type Transform } from "prosemirror-transform";
import type * as Y from "yjs";
import { changeSaid } from "../model/said.js";
import { type Moves, noMoves } from "../model/held.js";
import { isWhole, wholeWrites } from "../model/moves.js";
import { stepWrites } from "../model/steps.js";
import { allWritten, AT_ONCE, type YjsWrite } from "../model/writing.js";
import { textOf } from "./fold.js";
import { written } from "./write.js";

/** Whether a step splits a block or joins two: a marker comes or goes, and the letters around it stay. */
const isSeam = ({ from, to, slice }: ReplaceStep, doc: Node): boolean => slice.openStart > 0 || !doc.resolve(from).sameParent(doc.resolve(to));

/** What writes a step that says more than the documents before and after it, if it does. */
const writesOf = (text: Y.Text, { step, was, now, moves }: { step: Step; was: Node; now: Node; moves: Moves }): Iterable<YjsWrite> | undefined => {
  if (isWhole(step, was)) return wholeWrites(text, { step, doc: was, moves });
  return step instanceof ReplaceStep && isSeam(step, was) ? stepWrites(text, { was, now, map: step.getMap(), moves, most: Infinity }) : undefined;
};

/** Writes an edit whose steps say what the words are into Yjs. No letter is written again, but those of blocks that move. */
export const wordsWritten = (yjs: Y.Doc, { steps, docs, before, doc }: Transform): void => {
  const docAt = (at: number): Node => docs[at] ?? doc;
  const text = textOf(yjs);
  const moves = noMoves(text);
  let done = 0;
  for (const [at, step] of steps.entries()) {
    const writes = writesOf(text, { step, was: docAt(at), now: docAt(at + 1), moves });
    if (writes === undefined) continue;
    written(yjs, { was: docAt(done), now: docAt(at), moves });
    allWritten(yjs, [writes, AT_ONCE]);
    done = at + 1;
  }
  written(yjs, { was: docAt(done), now: doc, moves });
  allWritten(yjs, [changeSaid(text, { moves, was: before, now: doc }), AT_ONCE]);
};
