import type { Shell } from "../../types.js";

/** What the comments need of the shell around them. */
export interface Commenting {
  shell: Shell;
  signedIn: boolean;
  /** Closes the panel. */
  close: () => void;
}
