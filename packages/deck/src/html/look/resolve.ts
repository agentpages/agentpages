import { lookOfTag } from "./base.js";
import { environmentOf, surroundingsIn, withBase } from "./environment.js";
import type { Environment, HtmlLook } from "./look.js";
import { setBackground, setEdges } from "./paint.js";
import { setDisplay, setPosition, setRest } from "./settings.js";
import { type Resolving, taken } from "./settle.js";
import { displayOfTag, markOf } from "./tags.js";
import { setValue } from "./value.js";
import { type Expander, type Setting, variablesWith } from "./variables.js";
import { inForce, type Reaching, winnersOf } from "./winners.js";

/** What reaches an element, and where that is. */
export interface Reached {
  reaching: readonly Reaching[];
  tag: string;
  around: Environment;
}

interface Resolved extends Reached {
  expander: Expander;
  /** Those of the theme, when it is the page that is read, whose variables become some. */
  tokens: Setting["tokens"];
  canvas: Resolving["surroundings"]["canvas"];
}

/** The look of an element from the declarations that stand for it. */
export const lookOf = ({ reaching, tag, around, expander, tokens, canvas }: Resolved): HtmlLook => {
  const ordered = inForce(reaching);
  const variables = variablesWith({ variables: around.variables, declarations: ordered.map(({ declaration }) => declaration), tokens, expander });
  const winners = winnersOf(ordered, { expander, variables });
  const look: HtmlLook = { entries: new Map(), strays: new Map(), misfits: [], display: displayOfTag(tag), isPositioned: false, behind: [], tagLook: lookOfTag(tag), environment: around, around };
  const outer: Resolving = { winners, look, surroundings: surroundingsIn(around, { around, canvas }) };
  const [size, color] = [taken(winners, "font-size"), taken(winners, "color")];
  if (size !== undefined) setValue("font-size", { winner: size, resolving: outer });
  if (color !== undefined) setValue("color", { winner: color, resolving: outer });
  withBase(look);
  const resolving: Resolving = { winners, look, surroundings: surroundingsIn(environmentOf(look, variables), { around, canvas }) };
  setDisplay(resolving);
  setPosition(resolving);
  setEdges(resolving);
  setBackground(resolving);
  setRest(resolving);
  look.environment = { ...environmentOf(look, variables), mark: markOf(tag, look) };
  return look;
};
