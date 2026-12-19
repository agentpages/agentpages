import { TextSelection } from "prosemirror-state";
import type { Editor } from "./doc-editor.ts";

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

/** Presses the button of a name that is shown, by its label or else by its words. */
export const click = ({ element }: Pick<Editor, "element">, name: string): void => {
  const found = [...element.ownerDocument.querySelectorAll("button")].find((button) => (button.getAttribute("aria-label") ?? button.textContent) === name && button.closest("[hidden]") === null);
  if (found === undefined) throw new Error(`There is no button "${name}".`);
  found.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
  found.click();
};
