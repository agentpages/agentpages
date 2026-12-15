import type { Node } from "prosemirror-model";
import type * as Y from "yjs";
import { type Run, typeIn } from "../model/flat.js";
import { groupsIn } from "../model/nested.js";
import { piecesOf } from "../model/pieces.js";
import { type ProseRefusal, Refused } from "../model/refusal.js";
import { MOST_CELLS } from "../model/tables/grid.js";
import { unitsIn } from "../model/tables/units.js";
import { type Token, tokensIn } from "../model/tokens.js";
import { weightOfAll } from "../model/writes.js";

/** Whether a table would have more cells than one can have, once each of its rows is in each of its columns. */
const isTooLarge = (group: readonly Run[]): boolean => {
  const rows = group.filter((run) => typeIn(run) === "row").length;
  const columns = new Set(group.flatMap(({ marker }) => (marker !== null && marker.get("type") === "cell" ? [marker.get("column")] : [])));
  return rows * columns.size > MOST_CELLS;
};

/** What is wrong with a text that has a table of too many cells. */
export const tooLargeIn = (text: Y.Text): string | undefined =>
  groupsIn(text).some(isTooLarge) ? `The update makes a table of more than ${String(MOST_CELLS)} cells.` : undefined;

const rowIdIn = (tokens: readonly Token[]): unknown =>
  tokens.flatMap((token): unknown[] => ("node" in token && token.node.type.name === "row" ? [token.node.attrs.id] : [])).at(0);

/** What each row of the tables of a document takes, with those that its merged cells hold it together with, by the name of the first. */
const rowsOf = (doc: Node): Map<unknown, number> =>
  new Map(
    unitsIn(tokensIn(piecesOf(doc.children)))
      .filter(({ isWhole }) => isWhole)
      .map(({ tokens }): [unknown, number] => [rowIdIn(tokens), weightOfAll(tokens)]),
  );

/** The refusal of an edit that makes a row too large for an editor to write it again in one update. */
export const largeRowIn = ({ was, now, maxUpdateBytes }: { was: Node; now: Node; maxUpdateBytes: number }): ProseRefusal | undefined => {
  const before = rowsOf(was);
  const isLarge = [...rowsOf(now)].some(([id, bytes]) => bytes > maxUpdateBytes && bytes > (before.get(id) ?? 0));
  if (!isLarge) return undefined;
  const message = `A row of a table, with the rows that its merged cells reach, can take ${String(maxUpdateBytes)} bytes. Put less into its cells, split it into several rows, or write the words as blocks beside the table.`;
  return new Refused("row_too_large", { message }).refusal;
};
