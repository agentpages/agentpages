import type { DeckOp } from "@agentpages/protocol";
import { insert } from "../insert.js";
import type { Bench } from "../targets.js";
import { areCells, type HeldTable, tableOf } from "./cells.js";
import { insertWords } from "./edits.js";
import { insertLines, insertRows } from "./lines.js";

type Inserting = Extract<DeckOp, { op: "insert" }>;

/** The table that something goes in at the start or the end of. */
const tableAt = (bench: Bench, { at, side }: Pick<Inserting, "at" | "side">): HeldTable | undefined => ("element" in at && (side === "start" || side === "end") ? tableOf(bench, at.element) : undefined);

/** Inserts words beside others, rows or columns, or things of their own. */
export const insertAny = (bench: Bench, { at, ...op }: Inserting): void => {
  if ("find" in at) {
    insertWords(bench, { ...op, at });
    return;
  }
  if ("element" in at && areCells(at)) {
    insertLines(bench, { ...op, at });
    return;
  }
  const table = tableAt(bench, { at, side: op.side });
  if (table === undefined) insert(bench, { ...op, at });
  else insertRows(bench, { ...op, table });
};
