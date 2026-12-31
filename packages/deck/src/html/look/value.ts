import type { StyleName } from "../../properties/styles.js";
import type { CssPart } from "../css/nodes.js";
import { orUnfit, Unfit } from "../faults/unfit.js";
import type { Surroundings } from "../values/amount.js";
import { valueText } from "../values/read.js";
import { wideWord } from "../values/shorthands.js";
import { INITIAL, isInherited } from "./base.js";
import type { Environment } from "./look.js";
import { entryOf, misfitOf, type Resolving } from "./settle.js";
import type { Winner } from "./winners.js";

/** The value that `inherit` and its like stand for. */
const wideValue = (name: StyleName, { word, around }: { word: string; around: Environment }): string => {
  const held = around.own[name] ?? (isInherited(name) ? around.inherited[name] : INITIAL[name]);
  return word === "inherit" || (word !== "initial" && isInherited(name)) ? held : INITIAL[name];
};

/** Gives an element a property, or says why its value cannot be kept. */
export const setValue = (name: StyleName, { winner, resolving: { look, surroundings } }: { winner: Winner; resolving: Resolving }): void => {
  const { parts, declaration } = winner;
  const value = parts instanceof Unfit ? parts : orUnfit(() => readValue(name, { parts, surroundings, around: look.around }));
  if (value instanceof Unfit) look.misfits.push(misfitOf(name, { declaration, unfit: value }));
  else look.entries.set(name, entryOf(winner, value));
};

const readValue = (name: StyleName, { parts, surroundings, around }: { parts: CssPart[]; surroundings: Surroundings; around: Environment }): string => {
  const word = wideWord(parts);
  return word === undefined ? valueText(name, { parts, around: surroundings }) : wideValue(name, { word, around });
};
