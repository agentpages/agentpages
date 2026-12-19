import type { ThingOp } from "@agentpages/things";
import type { DeckReading } from "../deck/deck.js";
import { slotsIn } from "../html/source/slots.js";
import { LAYOUTS, type Layouts } from "../theme/layouts.js";
import { STARTERS } from "../theme/starters.js";
import { layoutFrom } from "./html.js";
import { namedValues } from "./properties.js";
import { inField, refusedFor } from "./refused.js";
import type { Bench } from "./targets.js";

/** The layouts that a deck offers: its own, or the starters when it has none. */
export const layoutsOf = ({ layouts }: Pick<DeckReading, "layouts">): Layouts => (Object.keys(layouts).length === 0 ? STARTERS : layouts);

/** The names of the elements of a layout that are to be filled. */
export const namesIn = (html: string): string[] => slotsIn(html).map(({ name }) => name);

/** The names of the styles that some HTML names. */
export const classesIn = (html: string): Set<string> => new Set([...html.matchAll(/ class="([^"]+)"/gu)].flatMap(([, names = ""]) => names.split(" ")));

/** Each layout with the names of its elements, such as `quote(quote, by)`. */
export const layoutsText = (layouts: Layouts): string => Object.entries(layouts).map(([name, html]) => `${name}(${namesIn(html).join(", ")})`).join(" ");

const EXAMPLE = { agenda: '<section><h2 id="title" class="heading">Agenda</h2></section>' };

const htmlOf = ({ draft }: Bench, value: unknown): string | null => {
  if (value === null) return null;
  if (typeof value !== "string") throw refusedFor("attribute_value", `It is ${JSON.stringify(value)}, and takes the HTML of one <section>, or null.`);
  const html = layoutFrom(draft, value);
  const inner = slotsIn(html).find(({ depth }) => depth > 0);
  if (inner !== undefined) throw refusedFor("op_form", `The element with the id "${inner.name}" is in another with an id. Give an id only to the elements that are to be filled, and none of them in another.`);
  return html;
};

/** What sets layouts by their names, and removes those that are null. */
export const layoutOps = (bench: Bench, value: unknown): ThingOp[] => {
  const { draft } = bench;
  const had = Object.keys(draft.now.deck.layouts);
  const set = Object.fromEntries(namedValues(value, EXAMPLE).map(([name, html]) => [name, inField(name, () => htmlOf(bench, html))]));
  if (had.length === 0 && Object.values(set).some((html) => html !== null)) {
    draft.notices.add(`The deck has layouts of its own now: ${Object.keys(set).join(", ")}. Those it had before any was set are not there any more: ${Object.keys(STARTERS).join(", ")}.`);
  }
  return [{ op: "set", root: LAYOUTS, set }];
};
