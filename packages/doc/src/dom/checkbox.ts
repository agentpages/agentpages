import type { EditorView } from "prosemirror-view";

/** Ticks or unticks the task whose box was clicked. */
export const clickBox = (view: EditorView, { target }: Event): boolean => {
  if (!(target instanceof Element) || !target.matches(".checkbox") || !view.editable) return false;
  const $at = view.state.doc.resolve(view.posAtDOM(target, 0));
  view.dispatch(view.state.tr.setNodeAttribute($at.before(1), "checked", $at.node(1).attrs.checked !== true));
  return true;
};
