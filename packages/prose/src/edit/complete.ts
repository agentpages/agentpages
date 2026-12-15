import type { Transform } from "prosemirror-transform";
import { type Random, repairIds } from "../model/ids.js";
import { namedCells } from "./tables/repair.js";

/** Gives what an edit made what the person or agent did not say: ids of blocks and rows, and columns of cells. */
export const complete = (edit: Transform, random: Random): void => {
  namedCells(edit, random);
  repairIds(edit, random);
};
