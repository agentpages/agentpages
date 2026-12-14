import { gridOf } from "@agentpages/prose";
import { Plugin } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { setWidths } from "./commands.js";

/** How near the border of a cell a pointer has to be to drag it. */
const NEAR = 5;

/** A border that can be dragged: the right one of a column of a table. */
interface Border {
  table: HTMLTableElement;
  /** The position right before the table. */
  pos: number;
  col: number;
}

const slotOf = (view: EditorView, { table, cell }: { table: HTMLTableElement; cell: HTMLTableCellElement }): Border | undefined => {
  const $pos = view.state.doc.resolve(view.posAtDOM(cell, 0));
  const [pos, cellPos] = [$pos.before(1), $pos.before(3)];
  for (const { at, col, colspan } of gridOf($pos.node(1)).slots) {
    if (pos + 1 + Number(at) === cellPos) return { table, pos, col: col + colspan - 1 };
  }
  return undefined;
};

/** The border right of a pointer, if it is near one. */
const borderAt = (view: EditorView, { target, clientX }: MouseEvent): Border | undefined => {
  const cell = target instanceof Element ? target.closest("td") : null;
  if (cell === null || clientX < cell.getBoundingClientRect().right - NEAR) return undefined;
  for (const table of view.dom.querySelectorAll("table")) {
    if (table.contains(cell)) return slotOf(view, { table, cell });
  }
  return undefined;
};

/** How wide each column of a table is on the screen. */
const shownWidths = ({ table }: Border): number[] => {
  const cells = [...table.querySelectorAll("col")];
  const widths = [...table.querySelectorAll<HTMLTableCellElement>("tr:first-child > td")].flatMap((cell) =>
    Array.from({ length: cell.colSpan }, () => cell.getBoundingClientRect().width / cell.colSpan),
  );
  return cells.map((_, at) => Math.round(widths[at] ?? 0));
};

const preview = ({ table }: Border, widths: readonly number[]): void => {
  table.classList.add("sized");
  table.style.width = `${String(widths.reduce((sum, width) => sum + width, 0))}px`;
  [...table.querySelectorAll("col")].forEach((col, at) => {
    col.style.width = `${String(widths[at] ?? 0)}px`;
  });
};

/** Drags a border until the pointer is let go, and then sets the widths of all columns. */
const drag = (view: EditorView, { border, start }: { border: Border; start: MouseEvent }): void => {
  const widths = shownWidths(border);
  const from = widths[border.col] ?? 0;
  const moved = (event: MouseEvent): void => {
    widths[border.col] = Math.max(40, Math.round(from + event.clientX - start.clientX));
    preview(border, widths);
  };
  const done = (): void => {
    window.removeEventListener("mousemove", moved);
    window.removeEventListener("mouseup", done);
    view.dom.classList.remove("resizing");
    view.dispatch(setWidths(view.state, { pos: border.pos, widths }));
  };
  window.addEventListener("mousemove", moved);
  window.addEventListener("mouseup", done);
  view.dom.classList.add("resizing");
};

/** The borders between columns, which a person drags to make a column wider or narrower. */
export const resizing = (): Plugin =>
  new Plugin({
    props: {
      handleDOMEvents: {
        mousemove: (view, event) => {
          view.dom.classList.toggle("on-border", view.editable && borderAt(view, event) !== undefined);
        },
        mousedown: (view, event) => {
          const border = view.editable && event.button === 0 ? borderAt(view, event) : undefined;
          if (border === undefined) return;
          event.preventDefault();
          drag(view, { border, start: event });
        },
      },
    },
  });
