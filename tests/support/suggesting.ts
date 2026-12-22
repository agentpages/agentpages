import { proposed } from "@agentpages/prose";
import type { Transform } from "prosemirror-transform";
import { writeEdit } from "./body.ts";
import { click } from "./doc-caret.ts";
import { type Editor, others } from "./doc-editor.ts";
import { editingMarkdown } from "./doc-tables.ts";
import { counting } from "./prose.ts";
import { docOf } from "./suggested.ts";

/** A host that says the person is Ann. */
export const ANN = { get: () => Promise.resolve({ ok: true as const, value: { id: "v1", name: "Ann" } }) };

/** An editor of some Markdown, whose person suggests. */
export const suggesting = async (markdown: string): Promise<Editor> => {
  const editor = editingMarkdown(markdown, { identity: ANN });
  click(editor, "Suggesting");
  await Promise.resolve();
  await Promise.resolve();
  return editor;
};

/** Has Ben, by the id of his viewer, suggest an edit: named as he named himself, or not. */
export const suggestedBy = (editor: Editor, [name, change]: [string | undefined, (edit: Transform) => Transform]): void => {
  others(editor, (body) => { writeEdit(body, proposed(change(docOf(body)), { by: { s: "sugg1", id: "v-ben", ...(name === undefined ? {} : { name }) }, random: counting() }).edit); });
};

/** Has the agent suggest an edit. */
export const suggestedByAgent = (editor: Editor, change: (edit: Transform) => Transform): void => {
  others(editor, (body) => { writeEdit(body, proposed(change(docOf(body)), { by: { s: "sugg2", id: "agent" }, random: counting() }).edit); });
};
