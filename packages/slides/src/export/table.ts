import type { LaidOutCell, LaidOutTable } from "@agentpages/pptx";
import { background, borders, type Paint } from "./paint.js";
import { decoration, padding } from "./styles.js";
import { paragraphsOf } from "./text.js";

const cellOf = (node: HTMLTableCellElement, paint: Paint): LaidOutCell => {
  const css = getComputedStyle(node);
  const fill = background(css, paint);
  paint.losses.push(...decoration(css));
  if (css.verticalAlign === "baseline") paint.losses.push("Cell baseline alignment");
  if (css.transform !== "none") paint.losses.push("Cell rotation");
  const anchor = css.verticalAlign === "middle" || css.verticalAlign === "bottom" ? css.verticalAlign : "top";
  return {
    anchor, insets: padding(css, false), paragraphs: paragraphsOf(node, paint).paragraphs, colspan: node.colSpan, rowspan: node.rowSpan,
    borders: borders(css, paint.palette), fill,
  };
};

interface Slot {
  col: number;
  cell: LaidOutCell;
}

interface MeasuredRow {
  height: number;
  covered: Set<number>;
  cells: Slot[];
}

const widthsOf = (ends: ReadonlyMap<number, number>, count: number): number[] => {
  const widths: number[] = [];
  let start = 0;
  for (let end = 1; end <= count; end++) {
    if (!ends.has(end)) continue;
    const width = (Number(ends.get(end)) - Number(ends.get(start))) / (end - start);
    for (let at = start; at < end; at++) widths.push(width);
    start = end;
  }
  return widths;
};

const gridOf = (table: HTMLTableElement, paint: Paint) => {
  const rtl = getComputedStyle(table).direction === "rtl";
  const ends = new Map<number, number>();
  const rows: MeasuredRow[] = Array.from(table.rows, (row) => ({ height: row.getBoundingClientRect().height, covered: new Set(), cells: [] }));
  let count = 0;
  Array.from(table.rows).forEach((row, top) => {
    let at = 0;
    const place = (cell: HTMLTableCellElement): void => {
      while (rows[top]?.covered.has(at) === true) at++;
      const { left, right } = cell.getBoundingClientRect();
      ends.set(at, rtl ? -right : left);
      rows[top]?.cells.push({ col: at, cell: cellOf(cell, paint) });
      rows.slice(top, top + cell.rowSpan).forEach(({ covered }) => {
        for (let x = 0; x < cell.colSpan; x++) covered.add(at + x);
      });
      at += cell.colSpan;
      ends.set(at, rtl ? -left : right);
    };
    Array.from(row.cells).forEach(place);
    count = Math.max(count, at);
  });
  return { rtl, count, widths: widthsOf(ends, count), rows };
};

const filled = ({ height, covered, cells }: MeasuredRow, { count, rtl }: { count: number; rtl: boolean }) => {
  const all = [...cells];
  for (let col = 0; col < count; col++) if (!covered.has(col)) all.push({ col, cell: { paragraphs: [] } });
  all.sort((a, b) => (rtl ? b.col - a.col : a.col - b.col));
  return { height, cells: all.map(({ cell }) => cell) };
};

export const tableOf = (table: HTMLTableElement, paint: Paint): LaidOutTable | undefined => {
  const { rtl, count, widths, rows } = gridOf(table, paint);
  if (widths.length === 0) return undefined;
  return {
    kind: "table",
    widths: rtl ? widths.toReversed() : widths,
    rows: rows.map((row) => filled(row, { count, rtl })),
  };
};
