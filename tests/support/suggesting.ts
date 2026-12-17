import { click } from "./doc-caret.ts";
import type { Editor } from "./doc-editor.ts";
import { editingMarkdown } from "./doc-tables.ts";

const ANN = { get: () => Promise.resolve({ ok: true as const, value: { id: "v1", name: "Ann" } }) };

/** An editor of some Markdown, whose person suggests. */
export const suggesting = async (markdown: string): Promise<Editor> => {
  const editor = editingMarkdown(markdown, { identity: ANN });
  click(editor, "Suggesting");
  await Promise.resolve();
  await Promise.resolve();
  return editor;
};
