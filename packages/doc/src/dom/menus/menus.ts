import type { Plugin } from "prosemirror-state";
import type { Abilities } from "../behavior.js";
import { chips } from "../chips/chips.js";
import { bubble } from "./bubble.js";
import { handles } from "./handle.js";
import { links } from "./link.js";
import { slash } from "./slash.js";

/** The menus: they take a key before the editor does. */
export const menus = ({ chipSetup, openLink, files, frames }: Abilities): Plugin[] => {
  const link = links(openLink);
  return [
    slash({ ...chipSetup, canStore: files !== undefined, canFrame: frames !== undefined }),
    chips(chipSetup),
    link.plugin,
    bubble(link.edit),
    handles(),
  ];
};
