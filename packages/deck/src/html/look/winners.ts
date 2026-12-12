import { type CssPart, partsOf, splitAt } from "../css/nodes.js";
import type { Declaration, SheetRule } from "../css/sheet.js";
import { compareWeights, type Weight } from "../css/selector.js";
import { orUnfit, Unfit } from "../faults/unfit.js";
import { longhandsOf } from "../values/shorthands.js";
import type { Expander, Variables } from "./variables.js";

/** A declaration that reaches an element, and what decides whether it stands. */
export interface Reaching {
  declaration: Declaration;
  weight: Weight;
  isOwn: boolean;
  rule?: SheetRule;
}

/** The value of one property that stands, as parts, or why it cannot be read. */
export interface Winner extends Reaching {
  parts: CssPart[] | Unfit;
}

const rankOf = ({ declaration: { isImportant }, isOwn }: Reaching): number => Number(isImportant) * 2 + Number(isOwn);

/** In the order they apply, and of those that set the same only the last, which stands. */
export const inForce = (reaching: readonly Reaching[]): Reaching[] => {
  const standing = new Map<string, Reaching>();
  for (const one of reaching.toSorted((first, second) => rankOf(first) - rankOf(second) || compareWeights(first.weight, second.weight))) {
    standing.delete(one.declaration.name);
    standing.set(one.declaration.name, one);
  }
  return [...standing.values()];
};

/** Shows nothing on a still slide, or says what is so anyway. */
const WITHOUT_EFFECT = new Set([
  "cursor", "user-select", "-webkit-user-select", "-webkit-font-smoothing", "-moz-osx-font-smoothing", "text-rendering", "will-change", "pointer-events", "isolation",
  "transition", "transition-property", "transition-duration", "outline", "backface-visibility", "-webkit-print-color-adjust", "print-color-adjust", "font-kerning",
  "-webkit-text-size-adjust", "text-size-adjust", "scroll-behavior", "orphans", "widows", "-webkit-tap-highlight-color", "page-break-after", "break-after", "page-break-inside", "break-inside", "font-synthesis", "color-scheme",
]);

const isFontName = (name: string): boolean => name === "font" || name === "font-family";

const readAs = ({ declaration: { name, text } }: Reaching, { expander, variables }: { expander: Expander; variables: Variables }): [string, CssPart[]][] => {
  const parts = partsOf(text);
  return longhandsOf(name, expander.expand(parts, { variables, isFont: isFontName(name) && splitAt(parts, ",").length === 1 }));
};

/** What stands for each property that the declarations set. */
export const winnersOf = (reaching: readonly Reaching[], context: { expander: Expander; variables: Variables }): Map<string, Winner> => {
  const winners = new Map<string, Winner>();
  for (const one of reaching) {
    const { name } = one.declaration;
    if (name.startsWith("--") || WITHOUT_EFFECT.has(name)) continue;
    const longhands = orUnfit(() => readAs(one, context));
    const found: [string, CssPart[] | Unfit][] = longhands instanceof Unfit ? [[name, longhands]] : longhands;
    for (const [longhand, parts] of found) winners.set(longhand, { ...one, parts });
  }
  return winners;
};
