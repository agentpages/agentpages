import type * as Y from "yjs";
import { type Run, typeIn } from "../model/flat.js";
import { groupsIn } from "../model/nested.js";
import { MOST_CELLS } from "../model/tables/grid.js";

/** Whether a table would have more cells than one can have, once each of its rows is in each of its columns. */
const isTooLarge = (group: readonly Run[]): boolean => {
  const rows = group.filter((run) => typeIn(run) === "row").length;
  const columns = new Set(group.flatMap(({ marker }) => (marker !== null && marker.get("type") === "cell" ? [marker.get("column")] : [])));
  return rows * columns.size > MOST_CELLS;
};

/** What is wrong with a text that has a table of too many cells. */
export const tooLargeIn = (text: Y.Text): string | undefined =>
  groupsIn(text).some(isTooLarge) ? `The update makes a table of more than ${String(MOST_CELLS)} cells.` : undefined;
