import { partsOf } from "../css/nodes.js";
import { orUnfit, Unfit } from "../faults/unfit.js";
import { colourIn } from "../values/read.js";

/** A colour in the form the store has for it, when it is one. */
export const colourText = (value: unknown, current: string): unknown => {
  const colour = orUnfit(() => colourIn(partsOf(String(value)), current));
  return colour === undefined || colour instanceof Unfit ? value : colour;
};
