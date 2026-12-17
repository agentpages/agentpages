import type { Node } from "prosemirror-model";
import type * as Y from "yjs";
import { idsAt, yjsOf } from "./again.js";
import { blocksBetween } from "./between.js";
import { covered, lettersOf, type Respanned, uncovered, without } from "./cover.js";
import { startOf } from "./flat.js";
import { rootsOf } from "./roots.js";
import { spannedIn } from "./spans.js";
import { hasSpan, type isThreadLaterThan, threadHomesIn, wantedIn } from "./wanted.js";
import type { YjsWrite } from "./writing.js";

const changesIn = (text: Y.Text, [at, blocks]: [number, readonly Node[]]): Respanned[] => {
  const yjs = yjsOf(text);
  const [wanted, spansAt, rootOf] = [wantedIn(blocks), spannedIn(yjs), rootsOf(yjs)];
  return idsAt(text, [at, startOf(blocks)])
    .map((id, offset) => [rootOf(id), spansAt(id), wanted[offset] ?? []] as const)
    .map(([id, has, wants]) => ({ id, gone: without(has, wants), come: without(wants, has) }))
    .filter(({ gone, come }) => gone.length + come.length > 0);
};

interface Touched {
  /** Where the first of them begins in the text. */
  at: number;
  blocks: [was: readonly Node[], now: readonly Node[]];
}

/**
 * The blocks that a change touched, and the one before them: when the block after it is joined to it and brings no words,
 * it is the same block as before, with the marker of the other.
 */
const touchedIn = (was: Node, now: Node): Touched | null => {
  const between = blocksBetween(was, now);
  if (between === null) return null;
  const first = Math.max(0, between.first - 1);
  const before = now.children.slice(first, between.first);
  const [gone, come] = between.blocks;
  return { at: startOf(now.children.slice(0, first)), blocks: [[...before, ...gone], [...before, ...come]] };
};

/** A document before a change and after it, and the spans that letters keep though they have them no more in it. */
interface Spanning {
  was: Node;
  now: Node;
  keeps?: ReturnType<typeof isThreadLaterThan>;
}

/**
 * What says which letters and markers have which spans, once a change of a document is in its text and its moves are said:
 * only of the blocks it touched, and only what is not said already. Letters keep the spans that are asked to stay. When a
 * block with a thread comes, goes or moves, another marker that was said to have that thread too has it no more.
 */
export const spansWritten = function* (text: Y.Text, { was, now, keeps = () => false }: Spanning): Generator<YjsWrite> {
  const touched = touchedIn(was, now);
  if (touched === null || !touched.blocks.some(hasSpan)) return;
  const [yjs, { at, blocks: [before, after] }] = [yjsOf(text), touched];
  const isRehomed = threadHomesIn(before) !== threadHomesIn(after);
  const changes = changesIn(text, isRehomed ? [0, now.children] : [at, after]);
  for (const change of lettersOf(changes, "gone").filter(([cover]) => !keeps(cover))) yield* uncovered(yjs, change);
  for (const change of lettersOf(changes, "come")) yield* covered(yjs, change);
};
