import type { DeckCells, DeckOp } from "@agentpages/protocol";
import type { TableCell } from "../../html/content.js";
import { mustBeRead } from "../guard.js";
import { refusedFor } from "../refused.js";
import { elementsIn } from "../snapshot.js";
import { type Bench, foundIn } from "../targets.js";
import { changePart, rewriteLetters } from "./edits.js";
import { type TableAxis, gridOf, widthOf } from "./grid.js";
import type { TextPlace } from "./parts.js";
import { plainText } from "./runs.js";

type Replacing = Extract<DeckOp, { op: "replace" }>;

export type CellGuard = Pick<Replacing, "ifHash" | "force">;

export interface HeldTable {
  slide: string;
  element: string;
  rows: TableCell[][];
  /** How many of each it has now. */
  size: Record<TableAxis, number>;
}

/** Whether a target is of the cells of a table. */
export const areCells = (target: object): boolean => "row" in target || "col" in target;

/** The table with an id, or nothing when that is another element. */
export const tableOf = ({ draft }: Bench, element: string): HeldTable | undefined => {
  const { slide } = foundIn(elementsIn(draft.now), element);
  const content = draft.slide(slide).words.contents.get(element);
  if (content === undefined || !("rows" in content)) return undefined;
  return { slide, element, rows: content.rows, size: { row: content.rows.length, col: widthOf(gridOf(content.rows)) } };
};

/** The table whose rows and columns a target counts. They have the numbers they had before the edit. */
export const tableIn = (bench: Bench, target: DeckCells): HeldTable => {
  const { element } = target;
  const table = tableOf(bench, element);
  if (table === undefined) throw refusedFor("op_form", `target: ${element} is no table, and has no row or col.`);
  const counted = (axis: TableAxis): number => bench.draft.trail.countBefore({ element, axis }, table.size[axis]);
  const has = (axis: TableAxis): boolean => target[axis] === undefined || (target[axis] >= 1 && target[axis] <= counted(axis));
  if (has("row") && has("col")) return table;
  throw refusedFor("cell_none", `target: ${element} has ${String(counted("row"))} rows and ${String(counted("col"))} columns, counted from 1.`);
};

/** Where a row or a column is now, counted from 0. */
export const lineNow = ({ draft }: Bench, { element, axis, line }: { element: string; axis: TableAxis; line: number }): number => {
  const now = draft.trail.line({ element, axis }, line - 1);
  if (now === undefined) throw refusedFor("overlap", `An earlier op of this edit removed ${axis} ${String(line)} of ${element}. Leave this op out, or that one.`);
  return now;
};

/** The cells that a target names, by their numbers among all of the table. */
export const cellsIn = (bench: Bench, target: DeckCells): HeldTable & { cells: Set<number> } => {
  const table = tableIn(bench, target);
  const isAt = (axis: TableAxis): ((at: number) => boolean) => {
    const line = target[axis];
    if (line === undefined) return () => true;
    const now = lineNow(bench, { element: target.element, axis, line });
    return (at) => at === now;
  };
  const [isRow, isColumn] = [isAt("row"), isAt("col")];
  return { ...table, cells: new Set(gridOf(table.rows).filter((_, row) => isRow(row)).flatMap((line) => line.filter((_, col) => isColumn(col)))) };
};

const textOf = ({ rows }: Pick<HeldTable, "rows">, at: number): string => rows.flat().slice(at, at + 1).map(({ words }) => plainText(words)).join("");

/** Refuses to take words away from cells without the hash of their table, for a row may have come or gone above them. */
export const mustBeReadIn = (bench: Bench, { table, guard }: { table: HeldTable & { cells: Set<number> }; guard: CellGuard }): void => {
  if ([...table.cells].some((at) => textOf(table, at) !== "")) mustBeRead(bench, { named: { kind: "elements", ids: [table.element] }, guard });
};

/** Writes one cell anew, or empties it when there is nothing to write. */
export const replaceCell = (bench: Bench, { target, content, ...guard }: CellGuard & { target: DeckCells; content?: Replacing["content"] }): void => {
  const table = cellsIn(bench, target);
  const [at, ...more] = table.cells;
  if (at === undefined || more.length > 0) throw refusedFor("op_form", "target: a replace is of one cell. Send row and col. To write a row or a column anew, delete it and insert another there.");
  mustBeReadIn(bench, { table, guard });
  const part: TextPlace = { slide: table.slide, element: table.element, at };
  const range = { from: 0, to: textOf(table, at).length };
  if (content === undefined) changePart(bench, { part, range, change: () => [] });
  else rewriteLetters(bench, { part, range, content });
};
