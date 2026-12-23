import * as v from "valibot";
import { closed, described, type Raw, told } from "../common/schemas.js";
import type { DocLetters } from "./types.js";

/** Letters by their ids, which a view names to comment on them, and an agent may too. */
export const LettersSchema: Raw<DocLetters> = closed({
  chars: described(told(v.strictTuple([v.string(), v.string()]), "a list of two ids of letters"), "The ids of the first and the last letter."),
});
