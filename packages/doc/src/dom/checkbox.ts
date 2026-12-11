import type { EditorView } from "prosemirror-view";

/** Ticks or unticks the task whose box was clicked. */
export const clickBox = (view: EditorView, { target }: Event): boolean => {
  if (!(target instanceof Element) || !target.matches(".checkbox") || !view.editable) return false;
  const $at = view.state.doc.resolve(view.posAtDOM(target, 0));
  const pos = $at.depth === 0 ? $at.pos : $at.before(1);
  const task = view.state.doc.nodeAt(pos);
  if (task !== null) view.dispatch(view.state.tr.setNodeAttribute(pos, "checked", task.attrs.checked !== true));
  return task !== null;
};
