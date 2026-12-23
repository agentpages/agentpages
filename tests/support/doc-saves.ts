import { proseModel } from "@agentpages/prose";
import * as Y from "yjs";
import { answered, box, editing, type Editor, MAX_UPDATE_BYTES, reset } from "./doc-editor.ts";
import { type Kept, mergedInto, readText } from "./prose-live.ts";
import { inTurn } from "./store.ts";

/** Writes letters at the cursor in one change. */
export const insert = ({ view }: Pick<Editor, "view">, letters: string): void => {
  view.dispatch(view.state.tr.insertText(letters));
};

/** The Store takes so many saves, one after the other. */
export const answeredAll = (editor: Editor, saves: number): Promise<unknown> =>
  inTurn(Array.from({ length: saves }), async () => {
    await answered(editor);
    editor.timers.advance(250);
  });

/** An editor of a document, and the same document as a Store has it. */
export interface Page {
  editor: Editor;
  store: Kept;
}

/** Opens a document of a Store in an editor. */
export const opened = (store: Kept): Page => {
  const editor = editing([]);
  Y.applyUpdate(editor.stored, proseModel.state(store));
  reset(editor);
  box(editor).focus();
  return { editor, store };
};

/** Saves all that waits, and returns what the Store said was not whole, how many saves it took, and whether each fit. */
export const saved = async ({ editor, store }: Page): Promise<{ notices: string[]; saves: number; fit: boolean }> => {
  const before = editor.sent.length;
  editor.timers.advance(250);
  await answeredAll(editor, 40);
  const updates = editor.sent.slice(before).map(({ update }) => update);
  const notices = updates.flatMap((update) => mergedInto(store, update)?.notices ?? []);
  return { notices, saves: updates.length, fit: updates.every(({ length }) => length <= MAX_UPDATE_BYTES) };
};

/** The document as the Store has it, without the lines of ids. */
export const read = (store: Kept): string => readText(store).replaceAll(/^@.*$/gmu, "");
