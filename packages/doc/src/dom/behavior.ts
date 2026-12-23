import type { Files, Frames } from "@agentpages/client";
import type { ChipSetup } from "./chips/chips.js";
import type { ReviewPorts } from "./review/review.js";
import type { ScriptSource } from "./visuals/scripts.js";

/** What visuals need: where the scripts are, the files of the page, where the host stores them, and random numbers to name new ones. */
export interface VisualPorts extends ScriptSource {
  random: () => number;
  files?: Files;
  /** Other pages to show in frames, where the host has them. */
  frames?: Frames;
}

/** What an editor does with what is outside it. */
export interface Behavior extends VisualPorts {
  /** Opens a link out of the document that the person clicked. */
  openLink: (url: string) => void;
}

/** What an editor does, what its chips point to, and what reviewing needs. */
export interface Abilities extends Behavior, ReviewPorts {
  chipSetup: ChipSetup;
}
