import { isStyleName } from "../../properties/style-fault.js";
import { textOfAll, wordOf } from "../css/nodes.js";
import { Unfit } from "../faults/unfit.js";
import { entryOf, misfitOf, type Resolving, taken } from "./settle.js";
import { setValue } from "./value.js";

const DISPLAYS = /^(?:inline-)?(?:flex|grid)$|^block$/u;

/** The display of CSS, which a slide keeps only when it lays out what is in an element. */
export const setDisplay = ({ winners, look }: Resolving): void => {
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

/** `static` is as good as nothing. */
export const setPosition = (resolving: Resolving): void => {
  const winner = taken(resolving.winners, "position");
  if (winner === undefined || (!(winner.parts instanceof Unfit) && wordOf(winner.parts[0]) === "static")) return;
  setValue("position", { winner, resolving });
  resolving.look.isPositioned = resolving.look.entries.has("position");
};

/** All that is a property of its own. */
export const setRest = (resolving: Resolving): void => {
  for (const [name, winner] of resolving.winners) {
    if (isStyleName(name)) setValue(name, { winner, resolving });
    else if (winner.parts instanceof Unfit) resolving.look.misfits.push(misfitOf(name, { declaration: winner.declaration, unfit: winner.parts }));
    else resolving.look.strays.set(name, { name, parts: winner.parts, declaration: winner.declaration });
  }
};
