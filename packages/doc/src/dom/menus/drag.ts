import { depthOf, isHolder } from "@agentpages/prose";
import { NodeSelection, type Selection, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type Destination, relocate, selectedRun } from "../keys/arrange.js";
import { blocksOf, endOf, type Placed } from "../schema/blocks.js";
import { pixels } from "./floating.js";
import { make } from "./make.js";

/** How far a pointer goes before it drags. */
const SLACK = 5;

/** How near the edge of the window a pointer scrolls it. */
const EDGE = 48;

/** Selects a block, unless it is among the selected ones. */
export const selectBlock = (view: EditorView, { node, pos }: Placed): void => {
  const { from, to } = view.state.selection;
  if (from < pos + node.nodeSize && to > pos) return;
  const { doc, tr } = view.state;
  const selection: Selection = node.isTextblock ? TextSelection.create(doc, pos + 1) : NodeSelection.create(doc, pos);
  view.dispatch(tr.setSelection(selection));
};

/** Where what is dragged would go, and where on the screen that is. */
interface Drop extends Destination {
  top: number;
  left: number;
  width: number;
}

/** A block that is on the screen. */
interface Row {
  element: HTMLElement;
  block: Placed;
}

/** Where blocks may start on the screen: the left of the first depth, and how far each depth is from the one before. */
const marginsOf = ({ dom }: EditorView): { start: number; end: number; step: number } => {
  const { left, right } = dom.getBoundingClientRect();
  const { paddingLeft, paddingRight, fontSize } = getComputedStyle(dom);
  return { start: left + pixels(paddingLeft), end: right - pixels(paddingRight), step: pixels(fontSize) * 1.625 };
};

/** How deep blocks dropped between two go, as near to where the pointer is as they may. */
const depthAt = (view: EditorView, { x, before, after }: { x: number; before: Row | undefined; after: Row | undefined }): number => {
  const least = after === undefined ? 0 : depthOf(after.block.node);
  const most = before === undefined ? 0 : depthOf(before.block.node) + Number(isHolder(before.block.node));
  const { start, step } = marginsOf(view);
  return Math.max(Math.min(Math.round((x - start) / step), most), Math.min(least, most));
};

const rowsOf = (view: EditorView): Row[] => {
  const blocks = blocksOf(view.state.doc);
  return [...view.dom.children].flatMap((element, at) => {
    const block = blocks[at];
    return element instanceof HTMLElement && element.dataset.hidden !== "true" && block !== undefined ? [{ element, block }] : [];
  });
};

const dropAt = (view: EditorView, { x, y }: { x: number; y: number }): Drop | undefined => {
  const rows = rowsOf(view);
  const at = rows.findIndex(({ element }) => {
    const { top, height } = element.getBoundingClientRect();
    return y < top + height / 2;
  });
  const [after, before] = at === -1 ? [undefined, rows.at(-1)] : [rows[at], rows[at - 1]];
  const edge = after ?? before;
  if (edge === undefined) return undefined;
  const depth = depthAt(view, { x, before, after });
  const { start, end, step } = marginsOf(view);
  const left = start + depth * step;
  const { top, bottom } = edge.element.getBoundingClientRect();
  return { pos: after === undefined ? endOf(edge.block) : after.block.pos, depth, top: after === undefined ? bottom : top, left, width: end - left };
};

const scrollNear = (y: number): void => {
  if (y < EDGE) scrollBy(0, -EDGE / 4);
  if (y > innerHeight - EDGE) scrollBy(0, EDGE / 4);
};

const dropped = (view: EditorView, drop: Drop): void => {
  const edit = relocate(view.state, { run: selectedRun(view.state), pos: drop.pos, depth: drop.depth });
  if (edit !== undefined) view.dispatch(edit);
  view.focus();
};

/** Drags the selected blocks from a press of their handle, until it is released. Resolves to whether they were dragged. */
export const dragBlocks = (view: EditorView, { handle, press }: { handle: HTMLElement; press: PointerEvent }): Promise<boolean> => {
  const line = make("div", { attributes: { class: "drop", hidden: "" } });
  let drop: Drop | undefined;
  handle.setPointerCapture(press.pointerId);
  view.dom.after(line);
  const moved = ({ clientX, clientY }: PointerEvent): void => {
    if (drop === undefined && Math.hypot(clientX - press.clientX, clientY - press.clientY) < SLACK) return;
    scrollNear(clientY);
    drop = dropAt(view, { x: clientX, y: clientY });
    line.hidden = drop === undefined;
    if (drop !== undefined) line.style.cssText = `top: ${drop.top + scrollY}px; left: ${drop.left + scrollX}px; width: ${drop.width}px`;
  };
  return new Promise((resolve) => {
    const end = ({ type }: Event): void => {
      handle.removeEventListener("pointermove", moved);
      line.remove();
      if (type === "pointerup" && drop !== undefined) dropped(view, drop);
      resolve(drop !== undefined);
    };
    handle.addEventListener("pointermove", moved);
    handle.addEventListener("pointerup", end, { once: true });
    handle.addEventListener("pointercancel", end, { once: true });
  });
};
