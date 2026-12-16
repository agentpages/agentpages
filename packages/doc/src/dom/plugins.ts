import type { EditorState, Plugin } from "prosemirror-state";
import type { Abilities } from "./behavior.js";
import { keys } from "./keys/keymap.js";
import { menus } from "./menus/menus.js";
import { markdown } from "./rules.js";
import { structure } from "./structure/structure.js";
import { tables } from "./tables/editing.js";
import { visuals } from "./visuals/visuals.js";

/** All that an editor can do, with the toggles open that were in the state before. */
export const pluginsOf = (abilities: Abilities, before: EditorState): Plugin[] => [
  ...menus(abilities),
  ...structure(before),
  ...tables(),
  ...visuals(abilities),
  markdown(),
  ...keys(),
];
