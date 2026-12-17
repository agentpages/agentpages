import { proseModel } from "@agentpages/prose";
import { TextSelection } from "prosemirror-state";
import * as Y from "yjs";
import { posOf } from "./doc-caret.ts";
import { answered, box, editing, type Editor, reset, type Sources } from "./doc-editor.ts";
import { readText, writtenAs } from "./prose-live.ts";

/** An editor of a document that an agent wrote as Markdown. */
export const editingMarkdown = (markdown: string, sources: Sources = {}): Editor => {
  const editor = editing([], sources);
  Y.applyUpdate(editor.stored, proseModel.state(writtenAs(markdown)));
  reset(editor);
  box(editor).focus();
  return editor;
};

/** Opens an editor on a table document written as Markdown. */
export const editingTable = (markdown = "| a | b |\n|---|---|\n| c | d |"): Editor => editingMarkdown(markdown);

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
