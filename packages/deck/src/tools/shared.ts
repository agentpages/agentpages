import type { Style } from "../properties/styles.js";
import { themedKindOf } from "../html/write/kinds.js";
import type { ThemedKind } from "../theme/theme.js";
import { elementsIn, type Snapshot } from "./snapshot.js";

/** A slide or an element, which has a look of its own over those that it shares. */
export interface StyledThing {
  name: string;
  kind: ThemedKind | undefined;
  classes: readonly string[];
  style: Style;
  /** All that may name a colour or a font of the theme. */
  named: unknown;
}

/** Every slide and every element of a deck. */
export const lookedIn = (snapshot: Snapshot): StyledThing[] => [
  ...[...snapshot.slides].map(([id, { slide: { classes, style }, words: { notes } }]): StyledThing => ({ name: `the slide ${id}`, kind: "slide", classes, style, named: [style, notes] })),
  ...[...elementsIn(snapshot)].map(([id, { slide, element }]): StyledThing => {
    const { classes, style, attributes } = element;
    return { name: id, kind: themedKindOf(element), classes, style, named: [style, attributes.colors, snapshot.slides.get(slide)?.words.contents.get(id)] };
  }),
];

const MOST_LISTED = 30;

/** The first of some names, and how many more there are. */
export const someOf = (names: readonly string[]): string => {
  const more = names.length - MOST_LISTED;
  return `${names.slice(0, MOST_LISTED).join(", ")}${more > 0 ? ` and ${String(more)} more` : ""}`;
};
