import { wordOf } from "../css/nodes.js";
import type { LookEntry, Look, Stray } from "../look/look.js";
import type { Box, Inside } from "./boxes.js";

const SOLID = /[^ \t\n\r\f]/u;

const isSolid = (inside: Inside): boolean => "look" in inside || SOLID.test(inside.text);

const entryOf = (stray: Stray | undefined): LookEntry | undefined => {
  const value = wordOf(stray?.parts[0]);
  return stray === undefined || value === undefined ? undefined : { value, isOwn: false, declaration: stray.declaration };
};

/** A grid around one thing only centres it, which a flex group does too, and that a slide has. */
const asFlex = (look: Look): Look => {
  const entries = new Map(look.entries);
  const strays = new Map(look.strays);
  const across = entryOf(strays.get("justify-items")) ?? entries.get("justify-content");
  const down = entries.get("align-items") ?? entryOf(strays.get("align-content"));
  for (const name of ["justify-items", "align-content"]) strays.delete(name);
  entries.set("display", { value: "flex", isOwn: false });
  if (across !== undefined) entries.set("justify-content", across);
  if (down !== undefined) entries.set("align-items", down);
  return { ...look, entries, strays };
};

export const centred = (box: Box): Box => {
  const { look, display, children } = box;
  const isCentring = look.strays.has("justify-items") || look.strays.has("align-content");
  const isPlain = display.endsWith("grid") && !look.entries.has("grid-template-columns");
  return isCentring && isPlain && children.filter(isSolid).length <= 1 ? { ...box, look: asFlex(look), display: "flex" } : box;
};
