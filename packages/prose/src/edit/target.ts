import type { DocTarget } from "@agentpages/protocol";
import { blockNamed } from "../model/named.js";
import { type Block, idOf, partOf } from "../model/places.js";
import { Refused } from "../model/refusal.js";
import { outermost } from "../model/tables/grid.js";
import { cut } from "../model/text.js";
import { closest, find, type Hit, pendingWith, runsAcross } from "../read/find.js";
import { hitLines } from "../read/hits.js";
import { viewIn } from "../read/lines.js";

export type Words = Extract<DocTarget, { find: string }>;

const MOST_HITS = 5;

const notFound = (blocks: readonly Block[], quote: string): Refused => {
  const pending = pendingWith(blocks, quote);
  if (pending !== undefined) {
    const id = idOf(pending.node);
    return new Refused("find_none", { message: `Those words are the plan of pending block ${id}. Replace it with blocks: ["${id}"], which needs no guard.` });
  }
  const across = runsAcross(blocks, quote);
  if (across.length > 0) {
    const ids = JSON.stringify(outermost(across).map(({ node }) => idOf(node)));
    return new Refused("find_none", { message: `Those words run across blocks. Quote words of one block, or send blocks: ${ids}.`, current: viewIn(blocks, outermost(across)) });
  }
  const alike = closest(blocks, quote);
  const message = `Not found: "${cut(quote, 60)}". ${alike.length > 0 ? "The closest is below: quote it as it is." : "Read the document and quote it as it is."}`;
  return new Refused("find_none", { message, ...(alike.length > 0 ? { current: viewIn(blocks, outermost(alike)) } : {}) });
};

/** The blocks a quote is looked for in. */
export const amongOf = (blocks: readonly Block[], { within }: Pick<Words, "within">): readonly Block[] =>
  within === undefined ? blocks : partOf(blocks, blockNamed(blocks, within));

/** Every place that a quote is at. */
export const hitsOf = (blocks: readonly Block[], words: Words): Hit[] => find(amongOf(blocks, words), words.find);

/** The one of some places of a quote that it means: its `nth`, or its only one. */
export const hitAmong = (blocks: readonly Block[], { words, hits }: { words: Words; hits: readonly Hit[] }): Hit => {
  const { find: quote, nth } = words;
  const hit = hits[(nth ?? 1) - 1];
  if (hits.length === 0) throw notFound(amongOf(blocks, words), quote);
  if (hit === undefined || (nth === undefined && hits.length > 1)) {
    const message = `"${cut(quote, 60)}" is there ${String(hits.length)} times. Send nth, 1 to ${String(hits.length)}, or a longer quote.`;
    throw new Refused("find_repeats", { message, current: hitLines(blocks, { hits, most: MOST_HITS }) });
  }
  return hit;
};

/** The one place that a quote is at. */
export const hitOf = (blocks: readonly Block[], words: Words): Hit => hitAmong(blocks, { words, hits: hitsOf(blocks, words) });

/** At least one block. */
export type Blocks = [Block, ...Block[]];

/** The blocks with some ids, in the order of the document. */
export const namedIn = (blocks: readonly Block[], ids: readonly string[]): Blocks => {
  const named = new Set(ids.map((id) => blockNamed(blocks, id)));
  const [first, ...rest] = blocks.filter((block) => named.has(block));
  if (first === undefined) throw new Refused("block_gone", { message: "`blocks` is empty. Send the id of a block." });
  return [first, ...rest];
};
