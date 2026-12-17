import type { EditorState, Plugin } from "prosemirror-state";
import type * as Y from "yjs";
import type { Abilities } from "./behavior.js";
import { keys } from "./keys/keymap.js";
import { menus } from "./menus/menus.js";
import { blockLine, commentLine, commentTool, reviewPlugins } from "./review/review.js";
import { markdown } from "./rules.js";
import { structure } from "./structure/structure.js";
import { tables } from "./tables/editing.js";
import { visuals } from "./visuals/visuals.js";

/** All that an editor of a text can do, with the toggles open and the review that were in the state before. */
export const pluginsOf = (abilities: Abilities & { text: Y.Text }, before: EditorState): Plugin[] => [
  ...menus(abilities, { tool: commentTool(abilities), lines: blockLine(abilities) }),
  ...structure(before),
  ...tables(commentLine(abilities)),
  ...visuals(abilities),
  ...reviewPlugins(abilities, before),
  markdown(),
  ...keys(),
];
