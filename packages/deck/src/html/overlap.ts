import type { Style } from "../properties/styles.js";

const MARGINS = ["margin-top", "margin-right", "margin-bottom", "margin-left"] as const;

/** What can draw an element outside the place it has in the flow, with the value that does not. */
const SPREADING = [["transform", "none"], ["filter", "none"], ["box-shadow", "none"], ["height", "auto"], ["left", "auto"], ["top", "auto"], ["right", "auto"], ["bottom", "auto"]] as const;

/** Whether an element may be drawn where those beside it are. Elsewhere it does not matter which of them is painted first. */
export const isSpreading = (look: Style): boolean =>
  look.position === "absolute" || SPREADING.some(([name, none]) => (look[name] ?? none) !== none) || MARGINS.some((name) => look[name]?.startsWith("-") === true);
