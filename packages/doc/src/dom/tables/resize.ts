import { blocksOf, gridOf } from "@agentpages/prose";
import type { Node } from "prosemirror-model";
import { Plugin } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { listen } from "../menus/floating.js";
import { setWidths } from "./commands.js";

/** How near the border of a cell a pointer has to be to drag it. */
const NEAR = 5;

/** A border that can be dragged: the right one of a column of a table. */
interface Border {
  table: HTMLElement;
  /** The position right before the table. */
  pos: number;
  col: number;
}

/** The table that a cell is in, and the position right before it. */
const tableAt = (view: EditorView, cell: HTMLTableCellElement): { table: HTMLElement; pos: number; node: Node } | undefined => {
  const table = cell.closest<HTMLElement>("div.table");
  const found = blocksOf(view.state.doc).find(({ pos }) => view.nodeDOM(pos) === table);
  return table === null || found === undefined ? undefined : { table, ...found };
};

/** The border right of a pointer, if it is near one. */
const borderAt = (view: EditorView, { target, clientX }: MouseEvent): Border | undefined => {
  const cell = target instanceof Element ? target.closest("td") : null;
  if (cell === null || clientX < cell.getBoundingClientRect().right - NEAR) return undefined;
  const found = tableAt(view, cell);
  const slot = found === undefined ? undefined : gridOf(found.node).slots.find(({ at }) => view.nodeDOM(found.pos + 1 + Number(at)) === cell);
  return found === undefined || slot === undefined ? undefined : { table: found.table, pos: found.pos, col: slot.col + slot.colspan - 1 };
};

/** How wide each column of a table is on the screen. */
const shownWidths = ({ table }: Border): number[] => {
  const cells = [...table.querySelectorAll("col")];
  const first = table.querySelector("tr");
  const widths = [...(first?.children ?? [])].flatMap((cell) => {
    const span = cell instanceof HTMLTableCellElement ? cell.colSpan : 1;
    return Array.from({ length: span }, () => cell.getBoundingClientRect().width / span);
  });
  return cells.map((_, at) => Math.round(widths[at] ?? 0));
};

const preview = ({ table }: Border, widths: readonly number[]): void => {
  const element = table.querySelector("table");
  if (element === null) return;
  element.classList.add("sized");
  element.style.width = `${String(widths.reduce((sum, width) => sum + width, 0))}px`;
  [...element.querySelectorAll("col")].forEach((col, at) => {
    col.style.width = `${String(widths[at] ?? 0)}px`;
  });
};

/** Drags a border until the pointer is let go, and then sets the widths of all columns. */
const drag = (view: EditorView, { border, start }: { border: Border; start: MouseEvent }): void => {
  const widths = shownWidths(border);
  const from = widths[border.col] ?? 0;
  const moved = (event: Event): void => {
    if (event instanceof MouseEvent) widths[border.col] = Math.max(40, Math.round(from + event.clientX - start.clientX));
    preview(border, widths);
  };
  const stop = listen(window, {
    mousemove: moved,
    mouseup: () => {
      stop();
      view.dom.classList.remove("resizing");
      view.dispatch(setWidths(view.state, { pos: border.pos, widths }));
    },
  });
  view.dom.classList.add("resizing");
};

/** The borders between columns, which a person drags to make a column wider or narrower. */
export const resizing = (): Plugin =>
  new Plugin({
    props: {
      handleDOMEvents: {
        mousemove: (view, event) => {
          view.dom.classList.toggle("on-border", view.editable && borderAt(view, event) !== undefined);
          return false;
        },
        mousedown: (view, event) => {
          const border = view.editable && event.button === 0 ? borderAt(view, event) : undefined;
          if (border === undefined) return false;
          event.preventDefault();
          drag(view, { border, start: event });
          return true;
        },
      },
    },
  });
