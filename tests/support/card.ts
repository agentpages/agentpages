import { schema } from "@agentpages/prose";
import { caretAfter } from "./doc-caret.ts";
import type { Editor } from "./doc-editor.ts";
import { editingMarkdown } from "./doc-tables.ts";
import { suggestedBy } from "./suggesting.ts";

/** What the card at the caret says, or null while it is hidden. */
export const cardSays = (): string | null => {
  const card = [...document.querySelectorAll<HTMLElement>("[role=dialog][aria-label=Suggestion]")].at(-1);
  return card?.hidden === false ? (card.querySelector("span")?.textContent ?? null) : null;
};

/** The words of the buttons of the card. */
export const cardButtons = ({ element }: Editor): string[] => [...element.querySelectorAll<HTMLButtonElement>("[role=dialog][aria-label=Suggestion] button")].map(({ textContent }) => textContent);

/** An editor of "We ship" in which Ben suggests " soon", with the caret in it. */
export const soonByBen = (): Editor => {
  const editor = editingMarkdown("We ship");
  suggestedBy(editor, ["Ben", (edit) => edit.insert(8, schema.text(" soon"))]);
  caretAfter(editor, "so");
  return editor;
};
