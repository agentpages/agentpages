import type { CssPart } from "../css/nodes.js";
import type { Declaration } from "../css/sheet.js";
import { Unfit } from "../faults/unfit.js";
import type { Surroundings } from "../values/amount.js";
import { wideWord } from "../values/shorthands.js";
import type { HtmlLook, LookEntry, Misfit } from "./look.js";
import type { Winner } from "./winners.js";

/** An element whose look is being made, and what is left of what its declarations say. */
export interface Resolving {
  winners: Map<string, Winner>;
  look: HtmlLook;
  surroundings: Surroundings;
}

/** What stands for a property, which is then no longer left. */
export const taken = (winners: Map<string, Winner>, name: string): Winner | undefined => {
  const winner = winners.get(name);
  winners.delete(name);
  return winner;
};

export const misfitOf = (name: string, { declaration, unfit }: { declaration: Declaration; unfit: Unfit }): Misfit => {
  const code = unfit.code === "token_none" || unfit.code === "css_form" || unfit.code === "limit" ? unfit.code : "style_value";
  return { name, code, declaration, message: unfit.message };
};

export const entryOf = ({ declaration, rule, isOwn }: Winner, value: string): LookEntry => ({ value, isOwn, declaration, ...(rule && { rule }) });

/** The parts of a value that is put together from several properties. Throws `Unfit`. */
export const partsIn = (winner: Winner | undefined): CssPart[] => {
  if (winner?.parts instanceof Unfit) throw winner.parts;
  const parts = winner?.parts ?? [];
  const word = wideWord(parts);
  if (word === "inherit") throw new Unfit("inherit is not read here: write the value itself");
  return word === undefined ? parts : [];
};
