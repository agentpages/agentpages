import { Paragraph, Table, TableCell, TableRow, WidthType } from "docx";
import type { Node } from "prosemirror-model";
import { gridOf, type GridSlot } from "../../model/tables/grid.js";
import { shadesOf } from "./colors.js";
import { paragraphOf } from "./paragraphs.js";
import type { Notes } from "./runs.js";

const TWIPS_PER_PIXEL = 15;

const cellLook = ({ node, colspan, rowspan }: GridSlot): Omit<ConstructorParameters<typeof TableCell>[0], "children"> => {
  const fill = shadesOf(node.attrs.color)?.fill;
  const width = node.attrs.width === null ? undefined : Number(node.attrs.width) * TWIPS_PER_PIXEL;
  return {
    columnSpan: colspan,
    rowSpan: rowspan,
    ...(fill === undefined ? {} : { shading: { fill } }),
    ...(width === undefined ? {} : { width: { size: width, type: WidthType.DXA } }),
  };
};

const cellOf = (slot: GridSlot, notes: Notes): TableCell => {
  const paragraphs = slot.node.children.map((text) => paragraphOf(text, notes));
  return new TableCell({ ...cellLook(slot), children: paragraphs.length === 0 ? [new Paragraph({})] : paragraphs });
};

/** A table as Word has it: a merged cell is in the first row and column it covers. */
export const tableOf = (table: Node, notes: Notes): Table => {
  const { rows, slots } = gridOf(table);
  return new Table({
    rows: rows.map((_, row) => new TableRow({ tableHeader: row === 0 && table.attrs.header === true, children: slots.filter((slot) => slot.row === row).map((slot) => cellOf(slot, notes)) })),
  });
};
