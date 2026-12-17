import type { Node } from "prosemirror-model";
import { type Grid, gridOf, type GridSlot, upTo } from "../model/tables/grid.js";
import { cut } from "../model/text.js";
import type { TableLook } from "./look.js";
import { coverLooks } from "./review.js";

const SHORT = 16;

/** How a table starts, in a few words. */
export const tableStart = (table: Node): string => {
  const { rows, slots } = gridOf(table);
  const first = slots.filter(({ row }) => row === 0).map(({ node }) => cut(node.textBetween(0, node.content.size, " "), SHORT));
  return `| ${cut(first.join(" | "), SHORT * 4)} | (${String(rows.length)} rows)`;
};

const isAll = (slots: readonly GridSlot[], color: unknown): boolean => slots.every(({ node }) => node.attrs.color === color);

/** The cells of one colour: a row of them, or else a cell. */
const colorsIn = ({ slots }: Grid): TableLook[] => {
  const lines = new Map<number, GridSlot[]>();
  for (const slot of slots) lines.set(slot.row, [...(lines.get(slot.row) ?? []), slot]);
  return [...lines].flatMap(([row, line]) => {
    const colored = line.filter(({ node }) => node.attrs.color !== null);
    const [first] = colored;
    if (first !== undefined && isAll(line, first.node.attrs.color)) return [{ of: `row ${String(row + 1)}`, value: `color=${String(first.node.attrs.color)}` }];
    return colored.map(({ node, col }) => ({ of: `row ${String(row + 1)} col ${String(col + 1)}`, value: `color=${String(node.attrs.color)}` }));
  });
};

const spansIn = ({ slots }: Grid): TableLook[] =>
  slots.flatMap(({ row, col, ...spans }) =>
    (["colspan", "rowspan"] as const).filter((name) => spans[name] > 1).map((name) => ({ of: `row ${String(row + 1)} col ${String(col + 1)}`, value: `${name}=${String(spans[name])}` })),
  );

const columnsIn = (grid: Grid): TableLook[] =>
  upTo(grid.width).flatMap((col) => {
    const [first, ...more] = grid.slots.filter((slot) => slot.col === col && slot.colspan === 1);
    if (first === undefined) return [];
    const of = `col ${String(col + 1)}`;
    const aside = more.filter(({ node }) => node.attrs.align !== first.node.attrs.align);
    const widths = first.node.attrs.width === null ? [] : [{ of, value: `width=${String(first.node.attrs.width)}` }];
    return widths.concat(aside.map(({ row, node }) => ({ of: `row ${String(row + 1)} ${of}`, value: `align=${String(node.attrs.align ?? "left")}` })));
  });

const looksIn = (grid: Grid): TableLook[] => [...columnsIn(grid), ...colorsIn(grid), ...spansIn(grid)];

/** Each thing that a pipe table does not say of a table, apart, as `(row 2 col 1: colspan=2)`. */
export const lookLines = (table: Node): string[] => looksIn(gridOf(table)).map(({ of, value }) => `(${of}: ${value})`);

/** What a pipe table does not say of a table: the widths, colours and merged cells in it, as `set` takes them, and what is said of its rows and cells. */
export const tableLooks = (table: Node): string[] => {
  const grid = gridOf(table);
  const looks = new Map<string, string[]>();
  for (const { of, value } of [...looksIn(grid), ...coverLooks(table)]) looks.set(of, [...(looks.get(of) ?? []), value]);
  return [...looks].map(([of, values]) => `(${of}: ${values.join(", ")})`);
};
