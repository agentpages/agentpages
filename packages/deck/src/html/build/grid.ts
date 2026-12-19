import { wordOf } from "../css/nodes.js";
import type { LookEntry, HtmlLook, Stray } from "../look/look.js";
import type { HtmlBox, HtmlInside } from "./boxes.js";

const SOLID = /[^ \t\n\r\f]/u;

const isSolid = (inside: HtmlInside): boolean => "look" in inside || SOLID.test(inside.text);

const entryOf = (stray: Stray | undefined): LookEntry | undefined => {
  const value = wordOf(stray?.parts[0]);
  return stray === undefined || value === undefined ? undefined : { value, isOwn: false, declaration: stray.declaration };
};

/** A grid around one thing only centres it, which a flex group does too, and that a slide has. */
const asFlex = (look: HtmlLook): HtmlLook => {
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

/** `justify-items` does nothing in a flex group. */
const withoutIdle = (box: HtmlBox): HtmlBox => {
  const strays = new Map(box.look.strays);
  strays.delete("justify-items");
  return { ...box, look: { ...box.look, strays } };
};

export const centred = (box: HtmlBox): HtmlBox => {
  const { look, display, children } = box;
  if (look.strays.has("justify-items") && display.endsWith("flex")) return withoutIdle(box);
  const isCentring = look.strays.has("justify-items") || look.strays.has("align-content");
  const isPlain = display.endsWith("grid") && !look.entries.has("grid-template-columns");
  return isCentring && isPlain && children.filter(isSolid).length <= 1 ? { ...box, look: asFlex(look), display: "flex" } : box;
};
