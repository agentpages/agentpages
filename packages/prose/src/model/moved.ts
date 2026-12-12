import type { Node } from "prosemirror-model";
import { ReplaceStep, type Step, type Transform } from "prosemirror-transform";
import * as Y from "yjs";
import { yjsOf, idsAt, type Rewritten, sayAgain } from "./again.js";
import { spansWritten } from "./cover.js";
import { insertBlocks, sizeOf, startOf } from "./flat.js";
import { sharedIn, stepWritten, tokensOf } from "./steps.js";

/** A block that a change took out of a text or put into it, and the ids of its places there. */
interface Held {
  node: Node;
  ids: Y.ID[];
}

/** The whole blocks that a change took out of a text, and those that it put into it. */
export interface Moves {
  gone: Held[];
  come: Held[];
}

export const noMoves = (): Moves => ({ gone: [], come: [] });

const heldAt = (text: Y.Text, [start, nodes]: [number, readonly Node[]]): Held[] =>
  nodes.map((node, at) => ({ node, ids: idsAt(text, [start + startOf(nodes.slice(0, at)), sizeOf(node)]) }));

/** Whether a step takes whole blocks out, puts them in, or puts others in their place. */
export const isWhole = (step: Step, doc: Node): step is ReplaceStep => {
  if (!(step instanceof ReplaceStep) || step.slice.openStart > 0 || step.slice.openEnd > 0) return false;
  const [from, to] = [doc.resolve(step.from), doc.resolve(step.to)];
  const gone = new Set<unknown>(doc.children.slice(from.index(), to.index()).map(({ attrs }): unknown => attrs.id));
  return from.depth === 0 && to.depth === 0 && !step.slice.content.content.some(({ attrs }) => gone.has(attrs.id));
};

/** Writes a step that takes out or puts in whole blocks of a document, and notes which. */
export const wholeWritten = (text: Y.Text, { step, doc, moves }: { step: ReplaceStep; doc: Node; moves: Moves }): void => {
  const [from, to] = [doc.resolve(step.from).index(), doc.resolve(step.to).index()];
  const [start, gone, come] = [startOf(doc.children.slice(0, from)), doc.children.slice(from, to), step.slice.content.content];
  moves.gone = [...moves.gone, ...heldAt(text, [start, gone])];
  text.delete(start, startOf(gone));
  insertBlocks(text, [start, come]);
  moves.come = [...moves.come, ...heldAt(text, [start, come])];
};

/** The places of a block that are in its copy: those at its start and at its end that read the same. */
const pairsOf = (was: Held, now: Held): Rewritten[] => {
  const [start, end] = sharedIn(tokensOf([was.node]), tokensOf([now.node]));
  const shift = now.ids.length - was.ids.length;
  return was.ids.flatMap((id, at): Rewritten[] => {
    const copy = now.ids[at < start ? at : at + shift];
    return copy !== undefined && (at < start || at >= was.ids.length - end) ? [{ now: copy, was: id }] : [];
  });
};

/** Says of the blocks that a change took out and put in again, which is all Yjs knows of a move, which letters and markers they are. */
const sayMoved = (text: Y.Text, { gone, come }: Moves): void => {
  const left = [...gone];
  const copies = come.flatMap((now) => {
    const at = left.findIndex(({ node }) => node.attrs.id === now.node.attrs.id);
    return left.splice(at, Number(at >= 0)).flatMap((was) => pairsOf(was, now));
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
  const moves = noMoves();
  for (const [at, step] of steps.entries()) {
    const [was, now] = [docs[at] ?? doc, docs[at + 1] ?? doc];
    if (isWhole(step, was)) wholeWritten(text, { step, doc: was, moves });
    else stepWritten(text, [was, now]);
  }
  changeSaid(text, { moves, was: before, now: doc });
};
