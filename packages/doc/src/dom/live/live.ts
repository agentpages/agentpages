import { EditorState, type Plugin } from "prosemirror-state";
import type * as Y from "yjs";
import { schema } from "../schema/schema.js";
import { BINDING, binding, documentOf } from "./binding.js";

export { isForeign } from "./binding.js";
import { ids } from "./ids.js";
import { undoing } from "./undo.js";

export interface EditorOpening {
  random: () => number;
  /** What else the editor does. */
  plugins: readonly Plugin[];
}

/** The state of an editor of a live document. What it cannot show it leaves as it is, and the person cannot type. */
export const openState = (text: Y.Text, { random, plugins }: EditorOpening): EditorState => {
  const doc = documentOf(text);
  const state = EditorState.create({ schema, ...(doc === null ? {} : { doc }), plugins: [...plugins, undoing(text), ids(random), binding(text)] });
  return doc === null ? state.apply(state.tr.setMeta(BINDING, true)) : state;
};
