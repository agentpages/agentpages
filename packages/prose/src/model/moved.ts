import type { Node } from "prosemirror-model";
import { ReplaceStep, type Step, type Transform } from "prosemirror-transform";
import type * as Y from "yjs";
import { type Rewritten, sayAgain, yjsOf } from "./again.js";
import { spansWritten } from "./cover.js";
import { startOf } from "./flat.js";
import { andThen, type HeldPiece, heldAt, type Moves, noMoves } from "./moves.js";
import { insertPieces, lengthOfAll, piecesOf } from "./pieces.js";
import { sharedIn, stepWritten, tokensOf } from "./steps.js";

/** Whether a step takes whole blocks out, puts them in, or puts others in their place. */
export const isWhole = (step: Step, doc: Node): step is ReplaceStep => {
  if (!(step instanceof ReplaceStep) || step.slice.openStart > 0 || step.slice.openEnd > 0) return false;
  const [from, to] = [doc.resolve(step.from), doc.resolve(step.to)];
  const gone = new Set<unknown>(doc.children.slice(from.index(), to.index()).map(({ attrs }): unknown => attrs.id));
  return from.depth === 0 && to.depth === 0 && !step.slice.content.content.some(({ attrs }) => gone.has(attrs.id));
};

/** Writes a step that takes out or puts in whole blocks of a document, and returns which. */
export const wholeWritten = (text: Y.Text, [step, doc]: [ReplaceStep, Node]): Moves => {
  const [from, to] = [doc.resolve(step.from).index(), doc.resolve(step.to).index()];
  const start = startOf(doc.children.slice(0, from));
  const [was, now] = [piecesOf(doc.children.slice(from, to)), piecesOf(step.slice.content.content)];
  const gone = heldAt(text, [start, was]);
  text.delete(start, lengthOfAll(was));
  insertPieces(text, [start, now]);
  return { gone, come: heldAt(text, [start, now]) };
};

/** The places of a piece that are in its copy: those at its start and at its end that read the same. */
const pairsOf = (was: HeldPiece, now: HeldPiece): Rewritten[] => {
  const [start, end] = sharedIn(tokensOf([was.piece]), tokensOf([now.piece]));
  const shift = now.ids.length - was.ids.length;
  return was.ids.flatMap((id, at): Rewritten[] => {
    const copy = now.ids[at < start ? at : at + shift];
    return copy !== undefined && (at < start || at >= was.ids.length - end) ? [{ now: copy, was: id }] : [];
  });
};

/** The pieces found by each key, first to last. Two blocks have one key until the Store gives one of them another id. */
const byKey = (held: readonly HeldPiece[]): Map<string, HeldPiece[]> => {
  const found = new Map<string, HeldPiece[]>();
  for (const one of held) {
    const alike = found.get(one.piece.key);
    if (alike === undefined) found.set(one.piece.key, [one]);
    else alike.push(one);
  }
  return found;
};

/** Says of what a change took out and put in again, which is all Yjs knows of a move, which letters and markers it is. */
const sayMoved = (text: Y.Text, { gone, come }: Moves): void => {
  const left = byKey(gone);
  const copies = come.flatMap((now) => {
    const was = left.get(now.piece.key)?.shift();
    return was === undefined ? [] : pairsOf(was, now);
  });
  sayAgain(yjsOf(text), copies);
};

/** Says what cannot be seen in a text that a change was written into: which blocks it moved, and then which letters have spans. */
export const changeSaid = (text: Y.Text, { moves, was, now }: { moves: Moves; was: Node; now: Node }): void => {
  sayMoved(text, moves);
  spansWritten(text, [was, now]);
};

/** Writes into a text what an editor did, step by step, and says which blocks it moved and which letters have spans. */
export const stepsWritten = (text: Y.Text, { steps, docs, before, doc }: Transform): void => {
  let moves = noMoves();
  for (const [at, step] of steps.entries()) {
    const [was, now] = [docs[at] ?? doc, docs[at + 1] ?? doc];
    moves = andThen(moves, isWhole(step, was) ? wholeWritten(text, [step, was]) : stepWritten(text, [was, now]));
  }
  changeSaid(text, { moves, was: before, now: doc });
};
