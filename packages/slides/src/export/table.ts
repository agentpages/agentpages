import type { LaidOutCell, LaidOutTable } from "@agentpages/pptx";
import { background, borders, type Paint } from "./paint.js";
import { decoration, padding } from "./styles.js";
import { paragraphsOf } from "./text.js";

const cellOf = (node: HTMLTableCellElement, paint: Paint): LaidOutCell => {
  const css = getComputedStyle(node);
  const fill = background(css, paint);
  paint.losses.push(...decoration(css));
  if (css.verticalAlign === "baseline") paint.losses.push("Cell baseline alignment");
  if (css.transform && css.transform !== "none") paint.losses.push("Cell rotation");
  const anchor = css.verticalAlign === "middle" || css.verticalAlign === "bottom" ? css.verticalAlign : "top";
  return {
    anchor, insets: padding(css, false), paragraphs: paragraphsOf(node, paint).paragraphs, colspan: node.colSpan, rowspan: node.rowSpan,
    borders: borders(css, paint.palette), ...(fill !== undefined && { fill }),
  };
};

const columnsOf = (table: HTMLTableElement): number[] => {
  const ends = new Map<number, number>();
  const occupied = new Map<number, number>();
  let count = 0;
  for (const row of table.rows) {
    let at = 0;
    const measure = (cell: HTMLTableCellElement): void => {
      while (Number(occupied.get(at)) > row.rowIndex) at++;
      const { left, right } = cell.getBoundingClientRect();
      ends.set(at, left);
      for (let x = 0; x < cell.colSpan; x++) occupied.set(at + x, row.rowIndex + cell.rowSpan);
      at += cell.colSpan;
      ends.set(at, right);
    };
    Array.from(row.cells).forEach(measure);
    count = Math.max(count, at);
  }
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

export const tableOf = (table: HTMLTableElement, paint: Paint): LaidOutTable | undefined => {
  const [width, ...widths] = columnsOf(table);
  const [row, ...rows] = Array.from(table.rows, (node) => ({
    height: node.getBoundingClientRect().height, cells: Array.from(node.cells, (cell) => cellOf(cell, paint)),
  }));
  if (width === undefined || row === undefined) return undefined;
  return { kind: "table", widths: [width, ...widths], rows: [row, ...rows] };
};
