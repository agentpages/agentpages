import type { Plugin } from "prosemirror-state";
import type { Behavior } from "../behavior.js";
import { bubble } from "./bubble.js";
import { handles } from "./handle.js";
import { links } from "./link.js";
import { slash } from "./slash.js";

/** The menus: they take a key before the editor does. */
export const menus = ({ random, openLink, files, frames }: Behavior): Plugin[] => [slash({ random, canStore: files !== undefined, canFrame: frames !== undefined }), links(openLink), bubble(), handles()];
