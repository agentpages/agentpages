import type { Edit } from "../keys/edits.js";
import { become } from "../keys/kinds.js";
import type { InsertChoice } from "../menus/choices.js";
import { selectedBlock } from "../schema/blocks.js";
import { askForPage } from "./embed-insert.js";
import { pickPicture } from "./pictures.js";
import { STARTERS } from "./languages.js";

/** Makes the block at the caret a visual of a language, which starts as an example when the block is empty. */
const visual =
  (language: string): Edit =>
  (state) => {
    const edit = become("code", { language })(state);
    const isEmpty = selectedBlock(state).textContent === "";
    return isEmpty && edit !== undefined ? edit.insertText(String(STARTERS[language]), state.selection.from) : edit;
  };

/** The visuals a person can insert, and a picture where the page can store one. */
export const visualChoices = ({ canStore, canFrame }: { canStore: boolean; canFrame: boolean }): InsertChoice[] => {
  const visuals: [string, string, string][] = [
    ["Chart", "chart", "graph bars lines plot data"],
    ["Drawing", "svg", "svg vector shapes boxes"],
    ["Formula", "latex", "math equation tex"],
    ["Diagram", "mermaid", "flowchart sequence mermaid"],
    ["Data grid", "csv", "csv comma rows"],
    ["Markdown, shown", "markdown", "exhibit example rendered"],
  ];
  return [
    ...(canStore ? [{ label: "Picture", icon: "picture", words: "image photo upload", edit: pickPicture } satisfies InsertChoice] : []),
    ...(canFrame ? [{ label: "Page", icon: "open", words: "embed widget frame link", edit: askForPage } satisfies InsertChoice] : []),
    ...visuals.map(([label, language, words]): InsertChoice => ({ label, icon: "code", words, edit: visual(language) })),
  ];
};
