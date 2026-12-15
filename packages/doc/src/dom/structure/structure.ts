import type { EditorState, Plugin } from "prosemirror-state";
import { contents } from "./contents.js";
import { footnotes } from "./footnotes.js";
import { openIn, toggles } from "./toggles.js";

/** What keeps the structure of a document current: toggles, with those open that were in the state before, footnotes and tables of contents. */
export const structure = (before: EditorState): Plugin[] => [toggles(openIn(before)), footnotes(), contents()];
