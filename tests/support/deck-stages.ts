import { createDeckDocument, createSlideDocument, type DeckReading, readDeck, readSlide, type SlideElement, type SlideReading } from "@agentpages/deck";
import type { Stage } from "./deck-play.ts";

const idsIn = (elements: readonly SlideElement[]): string[] => elements.flatMap(({ id, children }) => [id, ...idsIn(children)]);

/** A slide: people move, restyle and regroup what is on it. */
export const SLIDE_STAGE: Stage<SlideReading> = {
  of: { ...createSlideDocument({ maxElements: 1000 }), read: readSlide },
  name: "slide",
  collection: "slides",
  roots: ["slide", "elements"],
  things: "elements",
  kinds: { holder: "group", leaf: "text" },
  ids: ({ slide, hashes }) => ({ there: Object.keys(hashes), shown: idsIn(slide.elements) }),
  restyle: (id, n) => [
    { op: "set", root: "elements", id, set: { [n % 2 === 0 ? "left" : "top"]: `${String(n)}px`, "class/s1": n % 3 === 0 ? null : true } },
    { op: "set", root: "slide", set: { "padding-top": `${String(n)}px` } },
  ],
};

/** A deck: people put its slides in order and in sections, and change its theme. */
export const DECK_STAGE: Stage<DeckReading> = {
  of: { ...createDeckDocument({ maxSlides: 1000, maxStyles: 100 }), read: readDeck },
  name: "deck",
  collection: "deck",
  roots: ["deck", "tokens", "kinds", "styles", "outline"],
  things: "outline",
  kinds: { holder: "section", leaf: "slide" },
  ids: ({ outline, hashes }) => ({ there: Object.keys(hashes.outline), shown: outline.flatMap((each) => [each.id, ...(each.kind === "section" ? each.slides.map(({ id }) => id) : [])]) }),
  restyle: (_id, n) => [
    { op: "set", root: "deck", set: { title: `Plan ${String(n)}` } },
    { op: "set", root: "kinds", set: { [`h${String(1 + (n % 3))}/font-size`]: `${String(n)}px` } },
    { op: "insert", root: "styles", things: [{ kind: "style", set: { name: `look${String(n % 4)}` } }], at: { side: n % 2 === 0 ? "start" : "end" } },
  ],
};
