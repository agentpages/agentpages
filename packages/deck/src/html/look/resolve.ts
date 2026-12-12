import { isStyleName } from "../../properties/check.js";
import type { Style } from "../../properties/styles.js";
import { textOfAll, wordOf } from "../css/nodes.js";
import { Unfit } from "../faults/unfit.js";
import type { Surroundings } from "../values/amount.js";
import { baseIn, environmentOf, pxOf } from "./environment.js";
import type { Environment, Look } from "./look.js";
import { setBackground, setEdges } from "./paint.js";
import { entryOf, misfitOf, type Resolving, taken } from "./settle.js";
import { setValue } from "./value.js";
import type { Variables } from "./variables.js";
import type { Winner } from "./winners.js";

const DISPLAYS = /^(?:inline-)?(?:flex|grid)$|^block$/u;

/** The display of CSS, which a slide keeps only when it lays out what is in an element. */
const setDisplay = ({ winners, look }: Resolving): void => {
  const winner = taken(winners, "display");
  if (winner === undefined) return;
  if (winner.parts instanceof Unfit) {
    look.misfits.push(misfitOf("display", { declaration: winner.declaration, unfit: winner.parts }));
    return;
  }
  look.display = wordOf(winner.parts[0]) ?? textOfAll(winner.parts);
  if (DISPLAYS.test(look.display)) look.entries.set("display", entryOf(winner, look.display.replace("inline-", "")));
  else look.strays.set("display", { name: "display", parts: winner.parts, declaration: winner.declaration });
};

const setPosition = (resolving: Resolving): void => {
  const winner = taken(resolving.winners, "position");
  if (winner === undefined || (!(winner.parts instanceof Unfit) && wordOf(winner.parts[0]) === "static")) return;
  setValue("position", { winner, resolving });
  resolving.look.isPositioned = resolving.look.entries.has("position");
};

const setRest = (resolving: Resolving): void => {
  for (const [name, winner] of resolving.winners) {
    if (isStyleName(name)) setValue(name, { winner, resolving });
    else if (winner.parts instanceof Unfit) resolving.look.misfits.push(misfitOf(name, { declaration: winner.declaration, unfit: winner.parts }));
    else resolving.look.strays.set(name, { name, parts: winner.parts, declaration: winner.declaration });
  }
};

interface Resolved {
  winners: Map<string, Winner>;
  tagLook: Style;
  display: string;
  around: Environment;
  variables: Variables;
  canvas: Surroundings["canvas"];
}

const withBase = (look: Look): void => {
  for (const [name, value] of Object.entries(baseIn(look.tagLook, look.around))) {
    if (isStyleName(name) && !look.entries.has(name)) look.entries.set(name, { value, isOwn: false });
  }
};

/** The look of an element from the declarations that stand for it. */
export const lookOf = ({ winners, tagLook, display, around, variables, canvas }: Resolved): Look => {
  const look: Look = { entries: new Map(), strays: new Map(), misfits: [], display, isPositioned: false, behind: [], tagLook, environment: around, around };
  const outer: Resolving = { winners, look, surroundings: { size: pxOf(around.inherited["font-size"]), colour: around.inherited.color, canvas } };
  const [size, color] = [taken(winners, "font-size"), taken(winners, "color")];
  if (size !== undefined) setValue("font-size", { winner: size, resolving: outer });
  if (color !== undefined) setValue("color", { winner: color, resolving: outer });
  withBase(look);
  const { inherited } = environmentOf(look, variables);
  const resolving: Resolving = { winners, look, surroundings: { size: pxOf(inherited["font-size"]), colour: inherited.color, canvas } };
  setDisplay(resolving);
  setPosition(resolving);
  setEdges(resolving);
  setBackground(resolving);
  setRest(resolving);
  look.environment = environmentOf(look, variables);
  return look;
};
