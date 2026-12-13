import type { EditorView } from "prosemirror-view";
import type { Placed } from "./schema/blocks.js";

/** Ticks or unticks a task. */
export const tickBox = (view: EditorView, { node, pos }: Placed): void => {
  if (view.editable) view.dispatch(view.state.tr.setNodeAttribute(pos, "checked", node.attrs.checked !== true));
};
