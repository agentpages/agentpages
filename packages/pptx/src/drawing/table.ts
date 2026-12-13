import type { LaidOutCell, LaidOutTable } from "../model/deck.js";
import { emu, measure, tag } from "../office/xml.js";
import { fillOf, strokeOf } from "./paint.js";
import { anchors, cellBody, type TextContext } from "./text.js";

const edges = [["left", "lnL"], ["right", "lnR"], ["top", "lnT"], ["bottom", "lnB"]] as const;

/** PowerPoint's own style "No Style, No Grid". A table that names none gets a grid in some viewers. */
const NO_GRID = tag("a:tblPr", { $: "<a:tableStyleId>{2D5ABB26-0587-4C30-8999-92F81FD0307C}</a:tableStyleId>" });

const properties = ({ fill, borders, insets = {}, anchor = "top" }: LaidOutCell, { loss }: TextContext): string => {
  const lines = edges.map(([edge, name]) => strokeOf(borders?.[edge], { name })).join("");
  return tag("a:tcPr", {
    marL: emu(insets.left ?? 0), marR: emu(insets.right ?? 0), marT: emu(insets.top ?? 0), marB: emu(insets.bottom ?? 0),
    anchor: anchors[anchor], $: lines + fillOf(fill, loss),
  });
};

interface GridCell {
  cell: LaidOutCell;
  look: string;
  x: number;
  y: number;
}

const render = ({ cell, look, x, y }: GridCell, context: TextContext): string => {
  const paragraphs = x === 0 && y === 0 ? cell.paragraphs : [];
  return tag("a:tc", {
    gridSpan: x === 0 ? cell.colspan : undefined, rowSpan: y === 0 ? cell.rowspan : undefined,
    hMerge: x > 0, vMerge: y > 0,
    $: tag("a:txBody", { $: cellBody(paragraphs, context) }) + look,
  });
};

const span = (size: number, available: number): number => {
  if (!Number.isInteger(size) || size < 1 || size > available) throw new RangeError("Invalid table span");
  return size;
};

const rowsOf = ({ rows, widths }: LaidOutTable, context: TextContext): string => {
  const grid = rows.map(({ height, cells }) => ({ height, cells, slots: new Map<number, GridCell>() }));
  return grid.map(({ height, cells, slots: row }, top) => {
    const free = widths.map((_, at) => at).filter((at) => !row.has(at));
    let cursor = 0;
    const place = (cell: LaidOutCell): void => {
      const left = free[cursor];
      if (left === undefined) throw new RangeError("Too many cells");
      const columns = span(cell.colspan ?? 1, widths.length - left);
      cursor += columns;
      const look = properties(cell, context);
      const lines = span(cell.rowspan ?? 1, rows.length - top);
      grid.slice(top, top + lines).forEach(({ slots: line }, y) => {
        for (let x = 0; x < columns; x++) {
          if (line.has(left + x)) throw new RangeError("Overlapping cells");
          line.set(left + x, { cell, look, x, y });
        }
      });
    };
    cells.forEach(place);
    const xml = widths.map((_, at) => {
      const slot = row.get(at);
      if (slot === undefined) throw new RangeError("Incomplete row");
      return render(slot, context);
    });
    return tag("a:tr", { h: emu(measure(height, [0, Infinity])), $: xml.join("") });
  }).join("");
};

export const tableOf = (table: LaidOutTable, context: TextContext): string => {
  const columns = table.widths.map((width) => tag("a:gridCol", { w: emu(measure(width, [0, Infinity])) })).join("");
  return tag("a:tbl", { $: NO_GRID + tag("a:tblGrid", { $: columns }) + rowsOf(table, context) });
};
