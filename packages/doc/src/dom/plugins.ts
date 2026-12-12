import type { EditorState, Plugin } from "prosemirror-state";
import type { Behavior } from "./behavior.js";
import { keys } from "./keys/keymap.js";
import { menus } from "./menus/menus.js";
import { markdown } from "./rules.js";
import { structure } from "./structure/structure.js";
import { tables } from "./tables/editing.js";
import { visuals } from "./visuals/visuals.js";

/** All that an editor can do, with the toggles open that were in the state before. */
export const pluginsOf = (behavior: Behavior, before: EditorState): Plugin[] => [
  ...menus(behavior),
  ...structure(before),
  ...tables(),
  ...visuals(behavior),
  markdown(),
  ...keys(),
];
