import { ySyncPlugin, ySyncPluginKey } from "@tiptap/y-tiptap";
import { EditorState, type Plugin } from "prosemirror-state";
import type * as Y from "yjs";
import { schema } from "../schema/schema.js";
import { giveTexts } from "./births.js";
import { caretKeeping } from "./caret.js";
import { ids } from "./ids.js";
import { recordSplits } from "./splits.js";
import { undoing } from "./undo.js";

export interface EditorOpening {
  random: () => number;
  /** What else the editor does. */
  plugins: readonly Plugin[];
  /** Is told when the last block was removed by others, so that the editor has to open the document anew. */
  emptied: () => void;
}

/** The state of an editor of a live document. What it cannot show it leaves as it is, and the person cannot type. */
export const openState = (body: Y.XmlFragment, { random, plugins, emptied }: EditorOpening): EditorState => {
  giveTexts(body);
  recordSplits(body);
  const onInvalidContent = (): void => {
    if (body.length === 0) queueMicrotask(emptied);
  };
  return EditorState.create({ schema, plugins: [ySyncPlugin(body, { onInvalidContent }), undoing(body), caretKeeping(), ids(random), ...plugins] });
};

/** Whether the document holds something that this editor does not know. */
export const isForeign = (state: EditorState): boolean => {
  const sync: ReturnType<typeof ySyncPluginKey.getState> | undefined = ySyncPluginKey.getState(state);
  return sync !== undefined && sync.binding.invalidContentError !== null;
};
