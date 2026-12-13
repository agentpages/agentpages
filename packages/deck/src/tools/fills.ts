import type { DeckFill } from "@agentpages/protocol";
import { faultIn, fill, type Filled } from "../html/fill.js";
import { STARTER_STYLES } from "../theme/starters.js";
import { addingOps } from "./adding.js";
import type { Draft } from "./draft.js";
import { mustBeFree, readInto } from "./html.js";
import { layoutsOf, layoutsText, namesIn } from "./layouts.js";
import { inField, refusedFor } from "./refused.js";
import { type NewSlide, newSlides } from "./slides.js";
import type { SlideWords } from "../html/content.js";

const layoutNamed = ({ now: { deck } }: Draft, name: string): string => {
  const layouts = layoutsOf(deck);
  const html = new Map(Object.entries(layouts)).get(name);
  if (html !== undefined) return html;
  throw refusedFor("target_none", `The deck has no layout ${JSON.stringify(name)}. There are: ${layoutsText(layouts)}.`);
};

const mustHaveNames = (layout: string, { layout: name, words = {} }: DeckFill): void => {
  const names = namesIn(layout);
  const unknown = Object.keys(words).filter((one) => !names.includes(one));
  if (unknown.length > 0) throw refusedFor("attribute_unknown", `words: the layout ${name} has no ${unknown.join(", ")}. It has: ${names.join(", ")}.`);
};

/** Adds the styles that a starter names and the theme does not have. */
const addStyles = (draft: Draft, layout: string): void => {
  const there = new Set(draft.now.deck.theme.styles.map(({ name }) => name));
  const named = new Set([...layout.matchAll(/ class="([^"]+)"/gu)].flatMap(([, names = ""]) => names.split(" ")));
  const styles = [...STARTER_STYLES].filter(([name]) => named.has(name) && !there.has(name)).map(([name, style]) => ({ id: draft.newId(), name, style }));
  draft.share(addingOps({ colors: {}, fonts: {}, kinds: {}, styles }));
};

const readFilled = (draft: Draft, { filled, names, kept }: { filled: Filled; names: ReadonlySet<string>; kept?: string }): NewSlide[] =>
  newSlides(readInto(draft, { html: filled.html, as: "slides", names, say: (fault) => faultIn(filled, fault), ...(kept !== undefined && { kept }) }));

/** A slide from a layout, and the names of what it got nothing for. */
const madeFrom = (draft: Draft, one: DeckFill): { slides: NewSlide[]; left: string[] } => {
  const layout = layoutNamed(draft, one.layout);
  mustHaveNames(layout, one);
  addStyles(draft, layout);
  const filled = fill(layout, { words: new Map(Object.entries(one.words ?? {})), notes: one.notes });
  const kept = one.id === undefined ? {} : { kept: mustBeFree(draft, one.id) };
  return { slides: readFilled(draft, { filled, names: new Set(namesIn(layout)), ...kept }), left: filled.left };
};

/** Makes slides from layouts. */
export const slidesOf = (draft: Draft, fills: readonly DeckFill[]): NewSlide[] => {
  const made = fills.map((one, at) => inField(`content.slides[${String(at)}]`, () => madeFrom(draft, one)));
  const left = made.flatMap(({ slides, left: names }) => (names.length === 0 ? [] : slides.map(({ id }) => `${names.join(", ")} of ${id}`)));
  if (left.length > 0) draft.notices.add(`Left out, for nothing was sent for them: ${left.join("; ")}.`);
  return made.flatMap(({ slides }) => slides);
};

/** Reads the notes of a slide, as they are in an `<aside>`. */
export const notesFrom = (draft: Draft, notes: string): SlideWords[][] =>
  readFilled(draft, { filled: fill("<section></section>", { words: new Map(), notes }), names: new Set() }).flatMap(({ words }) => words.notes);
