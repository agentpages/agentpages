import { notesHtml } from "../html/write/content.js";
import type { Draft } from "./draft.js";
import { notesFrom } from "./fills.js";
import { refusedFor } from "./refused.js";

/** Gives slides notes in place of those they have. What was there is in a notice, for nothing else keeps it. */
export const setNotes = (draft: Draft, { slides, notes }: { slides: readonly string[]; notes: unknown }): void => {
  if (notes !== null && typeof notes !== "string") throw refusedFor("attribute_value", `notes is ${JSON.stringify(notes)}, and takes HTML, such as <p>…</p>, or null.`);
  for (const slide of slides) {
    const { words } = draft.slide(slide);
    const now = notes === null ? [] : notesFrom(draft, notes);
    if (words.notes.length > 0 && JSON.stringify(words.notes) !== JSON.stringify(now)) draft.notices.add(`The notes of ${slide} were these, which nothing keeps: ${notesHtml(words.notes)}`);
    draft.change(slide, { words: { ...words, notes: now } });
  }
};
