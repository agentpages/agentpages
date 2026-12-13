import type { EditorView } from "prosemirror-view";

/** Ticks or unticks the task whose box was clicked, if one was. */
export const clickBox = (view: EditorView, { target }: Event): void => {
  if (!(target instanceof Element) || !target.matches(".checkbox") || !view.editable) return;
  const $at = view.state.doc.resolve(view.posAtDOM(target, 0));
  view.dispatch(view.state.tr.setNodeAttribute($at.before(1), "checked", $at.node(1).attrs.checked !== true));
};
