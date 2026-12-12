import type { EditorState, Plugin } from "prosemirror-state";
import { keys } from "./keys/keymap.js";
import { bubble } from "./menus/bubble.js";
import { handles } from "./menus/handle.js";
import { links } from "./menus/link.js";
import { slash } from "./menus/slash.js";
import { markdown } from "./rules.js";
import { structure } from "./structure/structure.js";
import { tables } from "./tables/editing.js";
import { type VisualPorts, visuals } from "./visuals/visuals.js";

/** What an editor does with what is outside it. */
export interface Behavior extends VisualPorts {
  /** Opens a link out of the document that the person clicked. */
  openLink: (url: string) => void;
}

/** The menus: they take a key before the editor does. */
const menus = ({ random, openLink, files, frames }: Behavior): Plugin[] => [slash({ random, canStore: files !== undefined, canFrame: frames !== undefined }), links(openLink), bubble(), handles()];

/** All that an editor can do, with the toggles open that were in the state before. */
export const pluginsOf = (behavior: Behavior, before: EditorState): Plugin[] => [
  ...menus(behavior),
  ...structure(before),
  ...tables(),
  ...visuals(behavior),
  markdown(),
  ...keys(),
];
