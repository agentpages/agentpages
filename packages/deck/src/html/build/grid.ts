import { textOfAll } from "../css/nodes.js";
import type { LookEntries, HtmlLook } from "../look/look.js";
import type { HtmlBox } from "./boxes.js";
import { entriesOf } from "./draft.js";
import { withoutStrays } from "./making.js";

const PLACE = /^(?:center|(?:flex-)?(?:start|end))$/u;

const strayPlace = ({ strays }: HtmlLook, name: string): string | undefined => {
  const value = textOfAll(strays.get(name)?.parts ?? []).toLowerCase();
  return PLACE.test(value) ? value : undefined;
};

/** Where the one column is. Only around one thing is it as wide as a flex group has it. */
const columnIn = ({ entries }: HtmlLook, isOne: boolean): string | undefined => {
  const column = entries.get("justify-content")?.value ?? "normal";
  return column === "normal" || (isOne && PLACE.test(column)) ? column : undefined;
};

/** The look of a flex group that places the same things in the same way, if there is one. */
const asFlex = (look: HtmlLook, isOne: boolean): LookEntries | undefined => {
  const column = columnIn(look, isOne);
  if (column === undefined) return undefined;
  const down = strayPlace(look, "align-content");
  const across = column === "normal" ? strayPlace(look, "justify-items") : column;
  if (down !== undefined) return entriesOf({ display: "flex", "flex-direction": "column", "justify-content": down, "align-items": across ?? "normal" });
  return isOne && across !== undefined ? entriesOf({ display: "flex", "justify-content": across }) : undefined;
};

const withoutPlaces = (look: HtmlLook): HtmlLook => withoutStrays(look, ["justify-items", "align-content"]);

/**
 * A grid that has no columns and only places what is in it is a flex group, which a slide has.
 * In a flex group of one line the places of a grid do nothing.
 */
export const centred = (box: HtmlBox, isOne: boolean): HtmlBox => {
  const { look, display } = box;
  if (display.endsWith("flex")) return { ...box, look: withoutPlaces(look) };
  const placed = display.endsWith("grid") && !look.entries.has("grid-template-columns") ? asFlex(look, isOne) : undefined;
  if (placed === undefined) return box;
  return { ...box, look: { ...withoutPlaces(look), entries: new Map([...look.entries, ...placed]) }, display: "flex" };
};
