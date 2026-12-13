import { pickedWithin, toggled } from "../../arrange/select/pick.js";
import type { Under } from "./under.js";

/** What is selected after a click: what was clicked, or what is in that when it was selected already. With Shift all else stays selected. */
export const clicked = ({ path, held, picked }: Under, { selected, isAdding }: { selected: readonly string[]; isAdding: boolean }): readonly string[] => {
  if (picked === undefined) return isAdding ? selected : [];
  if (isAdding) return toggled(selected, picked);
  return [held !== undefined && selected.length === 1 ? pickedWithin(path, held) : picked];
};
