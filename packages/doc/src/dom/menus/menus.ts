import type { Plugin } from "prosemirror-state";
import type { Abilities } from "../behavior.js";
import { chips } from "../chips/chips.js";
import type { MoreLines } from "../tables/controls.js";
import { bubble, type MoreTool } from "./bubble.js";
import { handles } from "./handle.js";
import { links } from "./link.js";
import { slash } from "./slash.js";

/** What another part of the editor adds to the menus: a tool to the bubble, and lines to the menu of a block. */
interface More {
  tool: MoreTool;
  lines: MoreLines;
}

/** The menus: they take a key before the editor does. */
export const menus = ({ chipSetup, openLink, files, frames }: Abilities, { tool, lines }: More): Plugin[] => {
  const link = links(openLink);
  return [
    slash({ ...chipSetup, canStore: files !== undefined, canFrame: frames !== undefined }),
    chips(chipSetup),
    link.plugin,
    bubble(link.edit, tool),
    handles(lines),
  ];
};
