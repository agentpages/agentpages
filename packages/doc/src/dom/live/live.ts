import { Unreadable } from "@agentpages/prose";
import { EditorState, type Plugin } from "prosemirror-state";
import { schema } from "../schema/schema.js";
import { binding, type Bound, documentOf } from "./binding.js";

export { type Bound, isForeign } from "./binding.js";
import { ids } from "./ids.js";
import { undoing } from "./undo.js";

export interface EditorOpening {
  random: () => number;
  /** What else the editor does. */
  plugins: readonly Plugin[];
}

/** The state of an editor of a live document. What it cannot show it leaves as it is, and the person cannot type. */
export const openState = (bound: Bound, { random, plugins }: EditorOpening): EditorState => {
  const doc = documentOf(bound.text);
  const isForeign = doc instanceof Unreadable;
  return EditorState.create({ schema, ...(isForeign ? {} : { doc }), plugins: [...plugins, undoing(bound), ids(random), binding(bound, isForeign)] });
};
