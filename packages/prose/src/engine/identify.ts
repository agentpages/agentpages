import type * as Y from "yjs";
import { LOOSE, type Run, typeIn } from "../model/flat.js";
import { named, type Naming, type Random } from "../model/ids.js";

const identified = (count: number): string => `Blocks without an id of their own got one: ${String(count)}.`;

/** The markers of some runs that have an id, which are all but those of a cell and of the end of a table. */
const markersIn = (runs: readonly Run[]): Y.Map<unknown>[] =>
  runs.flatMap((run) => (run.marker === null || typeIn(run) === "cell" || typeIn(run) === "end" ? [] : [run.marker]));

/** Takes away a column that no cell has, which is what letters before the first cell read as. */
const unnamed = (runs: readonly Run[]): void => {
  for (const { marker } of runs) if (marker?.get("column") === LOOSE) marker.delete("column");
};

/** Gives an id to every block and row that has none, or one that an earlier one has, and says so. */
export const identify = (runs: readonly Run[], naming: Naming): string[] => {
  const seen = new Set<unknown>([LOOSE]);
  const copies = markersIn(runs).filter((marker) => {
    const id = marker.get("id");
    const isCopy = typeof id !== "string" || seen.has(id);
    seen.add(id);
    return isCopy;
  });
  for (const marker of copies) marker.set("id", named(naming));
  unnamed(runs);
  return copies.length > 0 ? [identified(copies.length)] : [];
};

/** Ids for the blocks of a text that no block has yet. */
export const namingOf = (runs: readonly Run[], random: Random): Naming => ({ taken: new Set(markersIn(runs).map((marker) => marker.get("id"))), random });
