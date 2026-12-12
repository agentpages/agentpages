import type { DeckReading, Slide, Theme } from "@agentpages/deck";
import type { Canvas } from "../draw/slide-view.js";
import { titleOf } from "../draw/title.js";
import type { DeckNow } from "../live/feed.js";
import { type PlacedSlide, type SlideRun, runsOf } from "../place/order.js";
import type { Contents } from "../words/words.js";

/** A slide as it is now. */
interface SlideNow {
  slide: Slide;
  contents: Contents;
}

/** A deck as the view shows it. */
export interface ShownDeck {
  canvas: Canvas;
  theme: Theme;
  runs: SlideRun[];
  slides: PlacedSlide[];
  slide: (id: string) => SlideNow;
  title: (id: string) => string;
}

const EMPTY: Slide = { classes: [], style: {}, attributes: {}, elements: [] };

const NO_DECK: Pick<DeckReading, "attributes" | "theme" | "outline"> = { attributes: {}, theme: { colors: {}, fonts: {}, kinds: {}, styles: [] }, outline: [] };

const isSame = (one: Theme, other: Theme): boolean => JSON.stringify(one) === JSON.stringify(other);

/** What to show of a deck. The theme stays the same object while it says the same, so that no slide is drawn for nothing. */
export const shownDeck = (now: DeckNow, before: ShownDeck | undefined): ShownDeck => {
  const { attributes, theme, outline } = now.deck ?? NO_DECK;
  const runs = runsOf(outline);
  const slide = (id: string): SlideNow => ({ slide: now.slide(id) ?? EMPTY, contents: now.contents(id) });
  return {
    canvas: { width: attributes.size === "4:3" ? 1440 : 1920, height: 1080 },
    theme: before !== undefined && isSame(before.theme, theme) ? before.theme : theme,
    runs,
    slides: runs.flatMap(({ slides }) => slides),
    slide,
    title: (id) => {
      const one = slide(id);
      return titleOf(one.slide, one.contents);
    },
  };
};
