import { isStyleName } from "../../properties/style-fault.js";
import { textOfAll, wordOf } from "../css/nodes.js";
import { Unfit } from "../faults/unfit.js";
import type { HtmlLook } from "./look.js";
import { entryOf, misfitOf, type Resolving, taken } from "./settle.js";
import { setValue } from "./value.js";
import type { Winner } from "./winners.js";

/** The displays that lay out what is in an element, and what a slide keeps of each. */
const LAYOUTS: ReadonlyMap<string, string> = new Map([
  ["block", "block"],
  ["flex", "flex"],
  ["inline-flex", "flex"],
  ["grid", "grid"],
  ["inline-grid", "grid"],
]);

/** Keeps what no slide has beside the look, for what knows whether it matters there. */
const setAside = (look: HtmlLook, { name, parts, declaration }: Winner & { name: string }): void => {
  if (parts instanceof Unfit) look.misfits.push(misfitOf(name, { declaration, unfit: parts }));
  else look.strays.set(name, { name, parts, declaration });
};

/** The display of CSS, which a slide keeps only when it lays out what is in an element. */
export const setDisplay = ({ winners, look }: Resolving): void => {
  const winner = taken(winners, "display");
  if (winner === undefined) return;
  if (!(winner.parts instanceof Unfit)) look.display = textOfAll(winner.parts).toLowerCase();
  const layout = LAYOUTS.get(look.display);
  if (layout === undefined || winner.parts instanceof Unfit) setAside(look, { ...winner, name: "display" });
  else look.entries.set("display", entryOf(winner, layout));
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
    else setAside(resolving.look, { ...winner, name });
  }
};
