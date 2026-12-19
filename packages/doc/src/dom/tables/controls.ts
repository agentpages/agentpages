import { DOC_COLORS } from "@agentpages/protocol";
import { Plugin } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { commandOf, type Edit } from "../keys/edits.js";
import { createFloating, type Floating, listen, onOutside } from "../menus/floating.js";
import { iconButton, lineButton, make, press } from "../menus/make.js";
import { type Around, aroundIn } from "./around.js";
import { addLast, addLine, isMergeable, isSplittable, mergeCells, removeLines, removeTable, setCells, splitCell, toggleHeader } from "./commands.js";

type Axis = "row" | "col";

/** Makes the lines that something beside the table adds to its menus. */
export type MoreLines = (view: EditorView) => HTMLElement[];

/** The controls at the edges of the table of the caret. */
interface Controls {
  view: EditorView;
  grips: Record<Axis, HTMLButtonElement>;
  adds: Record<Axis, HTMLButtonElement>;
  menu: Floating;
  more: MoreLines;
}

const GRIP = 22;

const run = (view: EditorView, edit: Edit): void => {
  view.focus();
  commandOf(edit)(view.state, view.dispatch);
};

const swatches = (view: EditorView, { around, axis }: { around: Around; axis: Axis }): HTMLElement => {
  const shown: unknown = around.cell.node.attrs.color;
  const buttons = [null, ...DOC_COLORS].map((color) => {
    const button = iconButton({ label: color === null ? "No fill" : `${color.charAt(0).toUpperCase()}${color.slice(1)} fill`, sign: "", act: () => { run(view, setCells({ color }, { line: axis })); } });
    if (color !== null) button.dataset.highlight = color;
    press(button, color === shown);
    return button;
  });
  return make("div", { attributes: { role: "group", "aria-label": "Fill", class: "swatches" }, children: [make("small", { children: ["Fill"] }), ...buttons] });
};

const aligns = (view: EditorView, around: Around): HTMLElement => {
  const shown: unknown = around.cell.node.attrs.align;
  const buttons = (["left", "center", "right"] as const).map((to) => {
    const button = iconButton({ label: `Align ${to === "center" ? "centre" : to}`, icon: `align-${to}`, act: () => { run(view, setCells({ align: to === "left" ? null : to }, { line: "col" })); } });
    press(button, (shown ?? "left") === to);
    return button;
  });
  return make("div", { attributes: { role: "group", "aria-label": "Align", class: "swatches" }, children: [make("small", { children: ["Align"] }), ...buttons] });
};

const LINES: Record<Axis, { before: string; after: string; remove: string }> = {
  row: { before: "Insert row above", after: "Insert row below", remove: "Delete row" },
  col: { before: "Insert column left", after: "Insert column right", remove: "Delete column" },
};

/** What a menu of a row or a column has. */
const itemsOf = ({ view, more }: Pick<Controls, "view" | "more">, { around, axis }: { around: Around; axis: Axis }): [HTMLButtonElement, ...HTMLElement[]] => {
  const words = LINES[axis];
  const line = (label: string, edit: Edit): HTMLButtonElement => lineButton({ label, act: () => { run(view, edit); } });
  const removing = (label: string, edit: Edit): HTMLButtonElement => lineButton({ label, icon: "trash", act: () => { run(view, edit); } });
  const header = axis === "row" && around.area.row === 0 ? [line(around.table.attrs.header === true ? "Plain first row" : "Header row", toggleHeader)] : [];
  const cells = [...(isMergeable(around) ? [line("Merge cells", mergeCells)] : []), ...(isSplittable(around) ? [line("Split cell", splitCell)] : [])];
  return [
    line(words.before, addLine(axis, "before")),
    line(words.after, addLine(axis, "after")),
    ...header,
    ...cells,
    ...(axis === "col" ? [aligns(view, around)] : []),
    swatches(view, { around, axis }),
    ...more(view),
    make("hr"),
    removing(words.remove, removeLines(axis)),
    removing("Delete table", removeTable),
  ];
};

const openMenu = ({ view, menu, more }: Pick<Controls, "view" | "menu" | "more">, { axis, grip }: { axis: Axis; grip: HTMLButtonElement }): void => {
  const around = aroundIn(view.state);
  if (around === undefined) return;
  const items = itemsOf({ view, more }, { around, axis });
  menu.element.replaceChildren(...items);
  menu.show(grip.getBoundingClientRect());
  items[0].focus();
  const stop = onOutside([menu.element, grip], () => {
    stop();
    menu.hide();
  });
};

const place = (element: HTMLElement, { top, left }: { top: number; left: number }): void => {
  element.hidden = false;
  element.style.top = `${String(top + scrollY)}px`;
  element.style.left = `${String(left + scrollX)}px`;
};

const hideAll = ({ grips, adds }: Controls): void => {
  for (const element of [grips.row, grips.col, adds.row, adds.col]) element.hidden = true;
};

/** Where on the screen the table of the caret is: the box it scrolls in, all of it, and the cell of the caret. */
const rectsOf = (view: EditorView): [DOMRect, DOMRect, DOMRect] | undefined => {
  const around = view.editable && view.hasFocus() ? aroundIn(view.state) : undefined;
  if (around === undefined) return undefined;
  const [box, cell] = [view.nodeDOM(around.pos), view.nodeDOM(around.pos + 1 + Number(around.cell.at))];
  if (!(box instanceof HTMLElement) || !(cell instanceof HTMLElement)) return undefined;
  for (const table of box.querySelectorAll("table")) return [box.getBoundingClientRect(), table.getBoundingClientRect(), cell.getBoundingClientRect()];
  return undefined;
};

/** How far left the grip of a row can be: right of the handle of the block, where that is as high, so that both can be pressed. */
const besideHandle = (view: EditorView, { top, left }: { top: number; left: number }): number => {
  const handle = view.dom.ownerDocument.querySelector(".handle:not([hidden])")?.getBoundingClientRect();
  const isBeside = handle !== undefined && top < handle.bottom && top + GRIP > handle.top && left < handle.right;
  return isBeside ? handle.right + 2 : left;
};

/** Puts the controls at the edges of the table of the caret, and of its row and column. */
const follow = (controls: Controls): void => {
  const { view, grips, adds } = controls;
  const rects = rectsOf(view);
  if (rects === undefined) {
    hideAll(controls);
    return;
  }
  const [shown, whole, at] = rects;
  const right = Math.min(whole.right, shown.right);
  place(grips.col, { top: whole.top - GRIP / 2 - 2, left: Math.min(Math.max(at.left + at.width / 2, shown.left), right) - GRIP / 2 });
  const top = at.top + at.height / 2 - GRIP / 2;
  place(grips.row, { top, left: besideHandle(view, { top, left: shown.left + 1 }) });
  place(adds.col, { top: whole.top, left: right + 4 });
  adds.col.style.height = `${String(whole.height)}px`;
  place(adds.row, { top: whole.bottom + 4, left: shown.left });
  adds.row.style.width = `${String(right - shown.left)}px`;
};

const controlsOf = (view: EditorView, more: MoreLines): Controls => {
  const menu = createFloating({ editor: view.dom, attributes: { role: "menu", "aria-label": "Table", class: "floating lines table-menu" }, leave: () => { view.focus(); } });
  menu.element.addEventListener("click", () => { menu.hide(); });
  const grip = (axis: Axis): HTMLButtonElement => {
    const button = iconButton({ label: axis === "row" ? "Row menu" : "Column menu", icon: "grip", act: () => { openMenu({ view, menu, more }, { axis, grip: button }); } });
    button.className = `table-grip ${axis}`;
    return button;
  };
  const add = (axis: Axis): HTMLButtonElement => {
    const button = iconButton({ label: axis === "row" ? "Add a row" : "Add a column", icon: "plus", act: () => { run(view, addLast(axis)); } });
    button.className = `table-add ${axis}`;
    return button;
  };
  const controls: Controls = { view, menu, more, grips: { row: grip("row"), col: grip("col") }, adds: { row: add("row"), col: add("col") } };
  for (const element of [controls.grips.row, controls.grips.col, controls.adds.row, controls.adds.col]) {
    element.addEventListener("mousedown", (event) => { event.preventDefault(); });
    view.dom.after(element);
  }
  return controls;
};

/** Quiet controls at the edges of a table: a grip above the column and before the row of the caret, with a menu each, and a bar to add a column or a row at the end. */
export const controls = (more: MoreLines): Plugin =>
  new Plugin({
    view: (view) => {
      const shown = controlsOf(view, more);
      const again = (): void => { follow(shown); };
      const stop = listen(window, { resize: again, scroll: again });
      const scrolled = listen(view.dom, { scroll: again, focusin: again, focusout: again });
      view.dom.addEventListener("scroll", again, { capture: true });
      return {
        update: again,
        destroy: () => {
          stop();
          scrolled();
          view.dom.removeEventListener("scroll", again, { capture: true });
          shown.menu.remove();
          for (const element of [shown.grips.row, shown.grips.col, shown.adds.row, shown.adds.col]) element.remove();
        },
      };
    },
  });
