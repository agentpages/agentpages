import { relativePositionToAbsolutePosition, ySyncPluginKey, type SyncPluginState } from "@tiptap/y-tiptap";
import { type EditorState, Plugin, TextSelection, type Transaction } from "prosemirror-state";
import * as Y from "yjs";

type Binding = SyncPluginState["binding"];

/** Whether a block is in a fragment, in a table or not. */
const isWithin = (block: Y.XmlElement, body: Y.XmlFragment): boolean => block.parent === body || (block.parent instanceof Y.XmlElement && isWithin(block.parent, body));

/** Where a letter is now, unless the block it was in is gone. */
const placeOf = ({ doc, type, mapping }: Binding, position: Y.RelativePosition): number | null => {
  const found = Y.createAbsolutePositionFromRelativePosition(position, doc);
  const block = found?.type instanceof Y.XmlText ? found.type.parent : null;
  if (!(block instanceof Y.XmlElement) || !isWithin(block, type)) return null;
  return relativePositionToAbsolutePosition(doc, type, position, mapping);
};

const keptIn = ({ tr, selection }: EditorState, binding: Binding): Transaction | null => {
  const before = binding.beforeTransactionSelection;
  if (before?.type !== "text") return null;
  const [anchor, head] = [placeOf(binding, before.anchor), placeOf(binding, before.head)];
  if (anchor === null || head === null || (anchor === selection.anchor && head === selection.head)) return null;
  return tr.setSelection(TextSelection.create(tr.doc, anchor, head));
};

/**
 * Keeps the caret between the letters it was between when others write in the same block. What `@tiptap/y-tiptap` does
 * of itself counts letters from the start of a block that has an id.
 */
export const caretKeeping = (): Plugin =>
  new Plugin({
    appendTransaction: (...[, , state]) => {
      const sync: SyncPluginState | undefined = ySyncPluginKey.getState(state);
      return sync?.isChangeOrigin === true && !sync.isUndoRedoOperation ? keptIn(state, sync.binding) : null;
    },
  });
