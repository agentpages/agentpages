import type { Node } from "prosemirror-model";
import { ReplaceStep, type Step, type Transform } from "prosemirror-transform";
import type * as Y from "yjs";
import { setAttrs } from "../model/flat.js";
import { changeSaid, isWhole, wholeWritten } from "../model/moved.js";
import { andThen, type Moves, noMoves } from "../model/moves.js";
import { piecesOf } from "../model/pieces.js";
import { stepWritten } from "../model/steps.js";
import { piecesWritten } from "../model/written.js";
import { lookOf, textOf } from "./fold.js";

/** Writes what is different in a document into Yjs, so that whatever is the same merges with what others do. Returns what moved. */
export const written = (yjs: Y.Doc, [was, now]: [Node, Node]): Moves => {
  if (was === now) return noMoves();
  setAttrs(lookOf(yjs), [was, now]);
  return piecesWritten(textOf(yjs), [0, piecesOf(was.children), piecesOf(now.children)]);
};

/** Whether a step splits a block or joins two: a marker comes or goes, and the letters around it stay. */
const isSeam = ({ from, to, slice }: ReplaceStep, doc: Node): boolean => slice.openStart > 0 || !doc.resolve(from).sameParent(doc.resolve(to));

/** How a step is written that says more than the documents before and after it, if it does. */
const writerOf = (step: Step, doc: Node): ((text: Y.Text, after: Node) => Moves) | undefined => {
  if (isWhole(step, doc)) return (text) => wholeWritten(text, [step, doc]);
  return step instanceof ReplaceStep && isSeam(step, doc) ? (text, after) => stepWritten(text, [doc, after]) : undefined;
};

/** Writes an edit into Yjs. No letter is written again, but those of blocks that move. */
export const editWritten = (yjs: Y.Doc, { steps, docs, before, doc }: Transform): void => {
  const docAt = (at: number): Node => docs[at] ?? doc;
  let [moves, done] = [noMoves(), 0];
  for (const [at, step] of steps.entries()) {
    const write = writerOf(step, docAt(at));
    if (write === undefined) continue;
    moves = andThen(andThen(moves, written(yjs, [docAt(done), docAt(at)])), write(textOf(yjs), docAt(at + 1)));
    done = at + 1;
  }
  moves = andThen(moves, written(yjs, [docAt(done), doc]));
  changeSaid(textOf(yjs), { moves, was: before, now: doc });
};
