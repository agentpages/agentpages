import type { Style } from "../properties/styles.js";

const isSet = (value: string | undefined, nothing: string): boolean => value !== undefined && value !== nothing;

const OFFSETS = ["left", "top", "right", "bottom"] as const;

const MARGINS = ["margin-top", "margin-right", "margin-bottom", "margin-left"] as const;

/** Whether an element may be drawn where those beside it are. Elsewhere it does not matter which of them is painted first. */
export const isSpreading = (look: Style): boolean =>
  look.position === "absolute" ||
  isSet(look.transform, "none") ||
  isSet(look.filter, "none") ||
  isSet(look["box-shadow"], "none") ||
  isSet(look.height, "auto") ||
  OFFSETS.some((name) => isSet(look[name], "auto")) ||
  MARGINS.some((name) => look[name]?.startsWith("-") === true);
