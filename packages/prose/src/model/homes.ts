import * as Y from "yjs";
import { yjsOf } from "./again.js";
import { covered, uncovered } from "./cover.js";
import { runsIn } from "./flat.js";
import { SPANS } from "./names.js";
import { keysIn } from "./pieces.js";
import { markersIn } from "./roots.js";
import type { Cover } from "./schema.js";
import type { Spanned } from "./spans.js";
import { allWritten, AT_ONCE } from "./writing.js";

/** A block, a table, a row or a cell that can have spans. */
export interface Home {
  id: Y.ID;
  key: string;
  spans: Spanned;
}

/** What a run is the same by, also when an earlier version has a block of another type of its id. */
const homeKey = (marker: Y.Map<unknown>, key: string): string => (marker.get("type") === "cell" ? key : String(marker.get("id")));

/** The blocks, tables, rows and cells of a text, what each is the same by, and its spans. */
export const homesIn = (text: Y.Text): Home[] => {
  const marked = runsIn(text).flatMap(({ marker, spans = [] }) => (marker === null ? [] : [{ marker, spans }]));
  const [keys, ids] = [keysIn(marked.map(({ marker }) => marker)), markersIn(text)];
  return marked.flatMap(({ marker, spans }, at): Home[] => {
    const id = ids[at];
    return id === undefined ? [] : [{ id, key: homeKey(marker, keys[at] ?? ""), spans }];
  });
};

/** A thread, and the key of what it is on. */
export type Housed = [string, Cover];

const threadsOf = (homes: readonly Home[]): Housed[] => homes.flatMap(({ key, spans }) => spans.filter(({ kind }) => kind === "comment").map((thread): Housed => [key, thread]));

/** The threads on blocks, tables, rows and cells, and what each is on. */
export const housedIn = (text: Y.Text): Housed[] => threadsOf(homesIn(text));

/** Puts threads back on what they were on, where that is there still: a change took the marker they are said of, or gave it to another block. */
export const housedAgain = (text: Y.Text, was: readonly Housed[]): void => {
  if (was.length === 0) return;
  const [homes, yjs] = [homesIn(text), yjsOf(text)];
  const held = new Set(threadsOf(homes).map((housed) => JSON.stringify(housed)));
  yjs.transact(() => {
    for (const [key, thread] of was.filter((housed) => !held.has(JSON.stringify(housed)))) {
      const home = homes.find((each) => each.key === key);
      if (home === undefined) continue;
      allWritten(yjs, [uncovered(yjs, [thread, homes.map(({ id }) => id)]), AT_ONCE]);
      allWritten(yjs, [covered(yjs, [thread, [home.id]]), AT_ONCE]);
    }
  }, SPANS);
};

/** Undoes or redoes something, and leaves each thread on the block it was on. */
export const threadsHeld = <T>(text: Y.Text, change: () => T): T => {
  const was = housedIn(text);
  const changed = change();
  housedAgain(text, was);
  return changed;
};
