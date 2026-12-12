import type { LiveDocument } from "@agentpages/protocol";
import * as Y from "yjs";
import { againOf, onceEach } from "../model/again.js";
import { entriesOf, isTextMarker, LOOSE, type Run, runsIn } from "../model/flat.js";
import { freshId, type Random } from "../model/ids.js";
import { schema } from "../model/schema.js";
import { quoted } from "../model/text.js";
import { clientOf, randomFrom } from "./digest.js";
import { textOf } from "./fold.js";
import type { MergeEffect } from "./touched.js";

/** Ids for new blocks, the same whenever the same document is changed. */
export const randomIn = (yjs: Y.Doc, { session }: LiveDocument): Random => randomFrom(`${session}/${String(Y.encodeStateVector(yjs))}`);

/** Writes into a live document in the name of the Store. */
export const writing = (yjs: Y.Doc, [{ session }, write]: [LiveDocument, () => void]): void => {
  yjs.clientID = clientOf(session);
  yjs.transact(write);
};

const identified = (count: number): string => `Blocks without an id of their own got one: ${String(count)}.`;

const homed = (words: string): string => `Words that no block of text held were given a paragraph: ${quoted(words)}`;

/** The ids blocks have, and where new ones come from. */
interface Naming {
  taken: Set<unknown>;
  random: Random;
}

const named = (naming: Naming): string => {
  const id = freshId(naming.taken, naming.random);
  naming.taken.add(id);
  return id;
};

const markersIn = (runs: readonly Run[]): Y.Map<unknown>[] => runs.flatMap(({ marker }) => (marker === null ? [] : [marker]));

/** Gives an id to every block that has none, or one that an earlier block has, and returns how many it gave. */
const identify = (markers: readonly Y.Map<unknown>[], naming: Naming): number => {
  const seen = new Set<unknown>([LOOSE]);
  const copies = markers.filter((marker) => {
    const id = marker.get("id");
    const isCopy = typeof id !== "string" || seen.has(id);
    seen.add(id);
    return isCopy;
  });
  for (const marker of copies) marker.set("id", named(naming));
  return copies.length;
};

const wordsOf = ({ ops }: Run): string => ops.map(({ insert }) => String(insert)).join("");

/** Gives letters that no marker of a block of text ends a paragraph, from the last to the first, and returns their words. */
const home = (text: Y.Text, [runs, naming]: [readonly Run[], Naming]): string[] => {
  const homeless = runs.filter(({ marker }) => marker === null).toReversed();
  for (const run of homeless) text.insertEmbed(run.start + wordsOf(run).length, new Y.Map(entriesOf(schema.nodes.textblock.create({ id: named(naming) }))));
  return homeless.toReversed().map(wordsOf);
};

/** Whether letters are ended by no marker of a block of text. */
const isHomeless = (item: Y.Item): boolean => {
  let { right } = item;
  while (right !== null && (right.deleted || !right.countable)) ({ right } = right);
  return right === null || (right.content instanceof Y.ContentType && !isTextMarker(right.content.type));
};

/** What a merge leaves to mend. */
export interface Broken {
  /** Whether it says which letters are written again of others. */
  again: boolean;
  /** Whether it touched a marker, or brought letters that follow none. */
  blocks: boolean;
}

export const brokenBy = (yjs: Y.Doc, { brought, removed, markers }: MergeEffect): Broken => {
  const live = brought.filter(({ deleted }) => !deleted);
  return {
    again: live.some(({ parent }) => parent === againOf(yjs)),
    blocks: markers.size > 0 || removed.some(({ content }) => content instanceof Y.ContentType) || live.some((item) => item.content instanceof Y.ContentString && isHomeless(item)),
  };
};

/** Gives every block an id of its own, and letters that no block holds a paragraph, and says what it did. */
const mended = (yjs: Y.Doc, document: LiveDocument): string[] => {
  const text = textOf(yjs);
  const runs = runsIn(text);
  const markers = markersIn(runs);
  const naming = { taken: new Set<unknown>(markers.map((marker) => marker.get("id"))), random: randomIn(yjs, document) };
  const given = identify(markers, naming);
  return [...home(text, [runs, naming]).map(homed), ...(given > 0 ? [identified(given)] : [])];
};

/**
 * Repairs a live document after a merge, and says what was repaired: one of letters that are the same letter, an id of
 * its own on every block, and a block for every letter.
 */
export const repaired = (yjs: Y.Doc, { document, broken }: { document: LiveDocument; broken: Broken }): string[] => {
  let notices: string[] = [];
  if (!broken.again && !broken.blocks) return notices;
  writing(yjs, [
    document,
    () => {
      if (broken.again) onceEach(textOf(yjs));
      if (broken.blocks) notices = mended(yjs, document);
    },
  ]);
  return notices;
};
