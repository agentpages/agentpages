import type { EditorState, Plugin } from "prosemirror-state";
import { keys } from "./keys/keymap.js";
import { bubble } from "./menus/bubble.js";
import { handles } from "./menus/handle.js";
import { links } from "./menus/link.js";
import { slash } from "./menus/slash.js";
import { markdown } from "./rules.js";
import { contents } from "./structure/contents.js";
import { footnotes } from "./structure/footnotes.js";
import { openIn, toggles } from "./structure/toggles.js";
import { tables } from "./tables/editing.js";

/** What an editor does with what is outside it. */
export interface Behavior {
  random: () => number;
  /** Opens a link out of the document, where the host can. */
  openLink?: (url: string) => void;
}

/** All that an editor can do, with the toggles open that were in the state before. Menus take a key before the editor does. */
export const pluginsOf = ({ random, openLink }: Behavior, before: EditorState): Plugin[] => [
  slash(random),
  links(openLink),
  bubble(),
  handles(),
  toggles(openIn(before)),
  footnotes(),
  contents(),
  ...tables(random),
  markdown(),
  ...keys(),
];
