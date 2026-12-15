import { proseModel } from "@agentpages/prose";
import { TextSelection } from "prosemirror-state";
import * as Y from "yjs";
import { answered, box, editing, type Editor, reset } from "./doc-editor.ts";
import { readText, writtenAs } from "./prose-live.ts";

/** Where some words are. */
export const posOf = ({ view }: Pick<Editor, "view">, words: string): number => {
  let found = -1;
  view.state.doc.descendants((node, pos) => {
    if (found === -1 && node.isText && node.text?.includes(words) === true) found = pos + node.text.indexOf(words);
  });
  return found;
};

/** Puts the caret after some words. */
export const caretAfter = (editor: Pick<Editor, "view">, words: string): void => {
  const pos = posOf(editor, words) + words.length;
  editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(editor.view.state.doc, pos)));
};

/** Presses a button that is there to be seen. */
export const click = ({ element }: Editor, name: string): void => {
  const found = [...element.ownerDocument.querySelectorAll("button")].find((button) => button.getAttribute("aria-label") === name && button.closest("[hidden]") === null);
  if (found === undefined) throw new Error(`There is no button "${name}".`);
  found.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
  found.click();
};

/** Opens an editor on a table document written as Markdown. */
export const editingTable = (markdown = "| a | b |\n|---|---|\n| c | d |"): Editor => {
  const editor = editing([]);
  Y.applyUpdate(editor.stored, proseModel.state(writtenAs(markdown)));
  reset(editor);
  box(editor).focus();
  return editor;
};

/** Flushes an editor and reads its Markdown back without ids or hashes. */
export const readBack = async (editor: Editor): Promise<string> => {
  editor.flush();
  for (const { update } of editor.sent) Y.applyUpdate(editor.stored, update);
  await answered(editor);
  return readText({ session: "s", parts: [Y.encodeStateAsUpdate(editor.stored)] }).replace(/^@root.*\n/u, "").replaceAll(/^@\w+ [0-9a-f]{8}(?:\n| )/gmu, "");
};

/** Selects from the start of one cell's text to the end of another's. */
export const cellsBetween = (editor: Editor, [first, last]: [string, string]): void => {
  const { doc } = editor.view.state;
  editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(doc, posOf(editor, first), posOf(editor, last) + last.length)));
};
