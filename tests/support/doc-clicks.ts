import type { Editor } from "./doc-editor.ts";

const textHolding = ({ element }: Pick<Editor, "element">, words: string): Text => {
  const walker = element.ownerDocument.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) if (node instanceof Text && node.data.includes(words)) return node;
  throw new Error(`No words "${words}" are shown.`);
};

const pointAt = (editor: Pick<Editor, "view">, { text, offset }: { text: Text; offset: number }): void => {
  Object.assign(text.ownerDocument, { caretPositionFromPoint: () => ({ offsetNode: text, offset }) });
  Object.assign(editor.view.root, { elementFromPoint: () => text.parentElement });
};

const clickAt = (editor: Pick<Editor, "element" | "view">, { text, offset }: { text: Text; offset: number }): void => {
  pointAt(editor, { text, offset });
  const at = { bubbles: true, composed: true, button: 0, clientX: editor.view.posAtDOM(text, offset) * 10 };
  text.parentElement?.dispatchEvent(new MouseEvent("mousedown", { ...at, buttons: 1 }));
  text.parentElement?.dispatchEvent(new MouseEvent("mouseup", at));
};

/** Clicks in the middle of some shown words, as a person does with a mouse. */
export const clickWords = (editor: Pick<Editor, "element" | "view">, words: string): void => {
  const text = textHolding(editor, words);
  clickAt(editor, { text, offset: text.data.indexOf(words) + Math.floor(words.length / 2) });
};

/** Clicks just after the last letter of some shown words. */
export const clickAfter = (editor: Pick<Editor, "element" | "view">, words: string): void => {
  const text = textHolding(editor, words);
  clickAt(editor, { text, offset: text.data.indexOf(words) + words.length });
};
