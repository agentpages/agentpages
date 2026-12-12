import type { Node } from "prosemirror-model";
import { ReplaceStep, type Step } from "prosemirror-transform";
import type * as Y from "yjs";
import { idsAt, type Rewritten } from "./again.js";
import { sizeOf, startOf } from "./flat.js";
import { trimmed } from "./letters.js";
import { byKey } from "./ranges.js";
import { isSame, sizeIn, type Token, tokensOf } from "./tokens.js";
import { inserted } from "./writes.js";
import { deleted, type TextWrite } from "./writing.js";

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

/** Blocks that begin at a place of a text, with their ids there. */
const heldAt = (text: Y.Text, [start, nodes]: [number, readonly Node[]]): Held[] => {
  const ids = idsAt(text, [start, startOf(nodes)]);
  let at = 0;
  return nodes.map((node) => {
    const from = at;
    at += sizeOf(node);
    return { node, ids: ids.slice(from, at) };
  });
};

/** Whether a step takes whole blocks out, puts them in, or puts others in their place. */
export const isWhole = (step: Step, doc: Node): step is ReplaceStep => {
  if (!(step instanceof ReplaceStep) || step.slice.openStart > 0 || step.slice.openEnd > 0) return false;
  const [from, to] = [doc.resolve(step.from), doc.resolve(step.to)];
  const gone = new Set<unknown>(doc.children.slice(from.index(), to.index()).map(({ attrs }): unknown => attrs.id));
  return from.depth === 0 && to.depth === 0 && !step.slice.content.content.some(({ attrs }) => gone.has(attrs.id));
};

/** What writes a step that takes out or puts in whole blocks of a document. It notes which. */
export const wholeWrites = function* (text: Y.Text, { step, doc, moves }: { step: ReplaceStep; doc: Node; moves: Moves }): Generator<TextWrite> {
  const [from, to] = [doc.resolve(step.from).index(), doc.resolve(step.to).index()];
  const [start, gone, come] = [startOf(doc.children.slice(0, from)), doc.children.slice(from, to), step.slice.content.content];
  moves.gone = [...moves.gone, ...heldAt(text, [start, gone])];
  yield* deleted(text, [start, startOf(gone)]);
  yield* inserted(text, [start, tokensOf(come)]);
  moves.come = [...moves.come, ...heldAt(text, [start, come])];
};

/** The places of a block that are in its copy: those at its start and at its end that read the same. */
const pairsOf = (was: Held, now: Held): Rewritten[] => {
  const tokens: [Token[], Token[]] = [tokensOf([was.node]), tokensOf([now.node])];
  const differs = trimmed(tokens, isSame)({ was: 0, gone: tokens[0].length, now: 0, come: tokens[1].length });
  const [start, end] = [sizeIn(tokens[0].slice(0, differs.was)), sizeIn(tokens[0].slice(differs.was + differs.gone))];
  const shift = now.ids.length - was.ids.length;
  return was.ids.flatMap((id, at): Rewritten[] => {
    const copy = now.ids[at < start ? at : at + shift];
    return copy !== undefined && (at < start || at >= was.ids.length - end) ? [{ now: copy, was: id }] : [];
  });
};

/** What was taken out, each with what was put in of the same id, first to last. Two blocks may have one id until the Store gives one of them another. */
const pairedIn = ({ gone, come }: Moves): [Held, Held][] => {
  const left = byKey(gone, ({ node }): unknown => node.attrs.id);
  return come.flatMap((now): [Held, Held][] => {
    const was = left.get(now.node.attrs.id)?.shift();
    return was === undefined ? [] : [[was, now]];
  });
};

/** The letters and markers that a change took out and put in again, which is all Yjs knows of a move. */
export const movedIn = (moves: Moves): Rewritten[] => pairedIn(moves).flatMap(([gone, come]) => pairsOf(gone, come));
