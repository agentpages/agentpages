import { type TableArea, blankCell, type Grid, type GridPlace, gridOf, merged, slotAt, slotsIn, tableOf, unmerged, withLines, withoutLines } from "@agentpages/prose";
import type { Attrs, Node } from "prosemirror-model";
import { type Command, type EditorState, TextSelection, type Transaction } from "prosemirror-state";
import { goToNextCell } from "prosemirror-tables";
import { commandOf, type Edit } from "../keys/edits.js";
import { schema } from "../schema/schema.js";
import { type Around, aroundIn } from "./around.js";

export type Side = "before" | "after";

/** Puts the caret at the start of a cell. */
const focused = (edit: Transaction, { pos, focus }: { pos: number; focus: GridPlace }): Transaction => {
  const table = edit.doc.nodeAt(pos);
  const slot = table === null ? undefined : slotAt(gridOf(table), focus);
  return slot === undefined ? edit : edit.setSelection(TextSelection.near(edit.doc.resolve(pos + Number(slot.at) + 2)));
};

/** Makes the table around the selection what a grid says, and puts the caret in a cell of it. A table without cells goes. */
const changed = (state: EditorState, { around, grid, attrs = {}, focus }: { around: Around; grid: Grid; attrs?: Attrs; focus: GridPlace }): Transaction => {
  const { table, pos } = around;
  if (grid.rows.length === 0 || grid.width === 0) return state.tr.delete(pos, pos + table.nodeSize);
  const laid = tableOf(table, grid);
  const edit = state.tr.replaceWith(pos, pos + table.nodeSize, laid.type.create({ ...laid.attrs, ...attrs }, laid.content));
  const at = { row: Math.min(focus.row, grid.rows.length - 1), col: Math.min(focus.col, grid.width - 1) };
  return focused(edit, { pos, focus: at });
};

const onTable =
  (change: (around: Around, state: EditorState) => Transaction | undefined): Edit =>
  (state) => {
    const around = aroundIn(state);
    return around === undefined ? undefined : change(around, state);
  };

const AXES = { row: ["row", "rowspan"], col: ["col", "colspan"] } as const;

/** Adds a row or a column beside the cells selected. */
export const addLine = (axis: "row" | "col", side: Side): Edit =>
  onTable((around, state) => {
    const [at, span] = AXES[axis];
    const place = side === "before" ? around.area[at] : around.area[at] + around.area[span];
    const grid = withLines(around.grid, { axis, at: place, count: 1 });
    return changed(state, { around, grid, focus: { ...around.cell, [at]: place } });
  });

/** Adds a row after that of the caret, and puts the caret at its start. */
const addRowAfter: Edit = onTable((around, state) => {
  const row = around.area.row + around.area.rowspan;
  return changed(state, { around, grid: withLines(around.grid, { axis: "row", at: row, count: 1 }), focus: { row, col: 0 } });
});

/** Adds a row after the last, or a column after the last. */
export const addLast = (axis: "row" | "col"): Edit =>
  onTable((around, state) => {
    const at = axis === "row" ? around.grid.rows.length : around.grid.width;
    return changed(state, { around, grid: withLines(around.grid, { axis, at, count: 1 }), focus: { ...around.cell, [axis]: at } });
  });

/** Removes the rows or the columns of the cells selected. */
export const removeLines = (axis: "row" | "col"): Edit =>
  onTable((around, state) => {
    const [at, span] = AXES[axis];
    const grid = withoutLines(around.grid, { axis, at: around.area[at], count: around.area[span] });
    return changed(state, { around, grid, focus: { ...around.cell, [at]: Math.max(0, around.area[at] - 1) } });
  });

export const isMergeable = (around: Around): boolean => slotsIn(around.grid, around.area).length > 1;

export const mergeCells: Edit = onTable((around, state) =>
  isMergeable(around) ? changed(state, { around, grid: merged(around.grid, around.area), focus: around.area }) : undefined,
);

export const isSplittable = ({ cell }: Around): boolean => cell.rowspan > 1 || cell.colspan > 1;

export const splitCell: Edit = onTable((around, state) =>
  isSplittable(around) ? changed(state, { around, grid: unmerged(around.grid, around.cell), focus: around.cell }) : undefined,
);

/** Sets attributes of the cells selected, or of every cell in their rows or their columns. */
export const setCells = (attrs: Attrs, { line }: { line?: "row" | "col" } = {}): Edit =>
  onTable((around, state) => {
    const { grid, area } = around;
    const lines: Record<string, TableArea> = { row: { ...area, col: 0, colspan: grid.width }, col: { ...area, row: 0, rowspan: grid.rows.length } };
    const named = line === undefined ? area : (lines[line] ?? area);
    const cells = new Set(slotsIn(grid, named).map(({ node }) => node));
    const slots = grid.slots.map((slot) => (cells.has(slot.node) ? { ...slot, node: slot.node.type.create({ ...slot.node.attrs, ...attrs }, slot.node.content) } : slot));
    return changed(state, { around, grid: { ...grid, slots }, focus: around.cell });
  });

export const toggleHeader: Edit = onTable((around, state) => changed(state, { around, grid: around.grid, attrs: { header: around.table.attrs.header !== true }, focus: around.cell }));

export const removeTable: Edit = onTable(({ pos, table }, state) => state.tr.delete(pos, pos + table.nodeSize));

/** A table of empty cells with a header row. */
const tableNode = ({ rows, cols }: { rows: number; cols: number }): Node =>
  schema.nodes.table.create(
    { header: true },
    Array.from({ length: rows }, () => schema.nodes.row.create(null, Array.from({ length: cols }, () => blankCell(schema)))),
  );

/** Sets how wide every column of a table is. */
export const setWidths = (state: EditorState, { pos, widths }: { pos: number; widths: readonly number[] }): Transaction => {
  const table = state.doc.nodeAt(pos);
  const edit = state.tr;
  if (table === null) return edit;
  for (const { col, colspan, at, node } of gridOf(table).slots) {
    const width = widths[col];
    if (colspan === 1 && width !== undefined && node.attrs.width !== width) edit.setNodeAttribute(pos + 1 + Number(at), "width", Math.min(1200, Math.max(40, width)));
  }
  return edit;
};

const tableAfter = (state: EditorState): Transaction => {
  const { $from } = state.selection;
  const block = $from.node(1);
  const isBlank = block.isTextblock && block.content.size === 0 && block.attrs.kind === "paragraph";
  const pos = isBlank ? $from.before(1) : $from.after(1);
  const table = tableNode({ rows: 3, cols: 3 });
  const edit = isBlank ? state.tr.replaceWith(pos, pos + block.nodeSize, table) : state.tr.insert(pos, table);
  return edit.setSelection(TextSelection.near(edit.doc.resolve(pos + 4)));
};

/** Puts a table of three rows and three columns after the block of the caret, or in its place when that is empty, and the caret in its first cell. */
export const insertTable: Edit = (state) => (aroundIn(state) === undefined && state.selection.$from.depth > 0 ? tableAfter(state) : undefined);

/** Tab in the last cell adds a row. */
export const nextOrNew: Command = (state, dispatch) => goToNextCell(1)(state, dispatch) || (aroundIn(state) !== undefined && commandOf(addRowAfter)(state, dispatch));

/** Typing over selected cells empties them, and writes in the cell where the selection ends. */
export const typedOver = (text: string): Edit =>
  onTable((around, state) => {
    const edit = state.tr;
    const slots = slotsIn(around.grid, around.area).toSorted((one, other) => Number(other.at) - Number(one.at));
    for (const { at, node } of slots) {
      const pos = around.pos + 1 + Number(at);
      edit.replaceWith(pos + 1, pos + node.nodeSize - 1, schema.nodes.textblock.create());
    }
    const head = edit.mapping.map(around.pos + 1 + Number(around.cell.at));
    return edit.setSelection(TextSelection.create(edit.doc, head + 2)).insertText(text);
  });
