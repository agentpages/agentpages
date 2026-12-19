import { type Entries, entriesIn, hashesIn, type LiveThings, liveThings, opsFrom, type Undo, undoIn } from "@agentpages/things";
import type * as Y from "yjs";
import { LAYOUTS, type Layouts, layoutsLayout, readLayouts } from "../theme/layouts.js";
import { readTheme, stylesTree, THEME_ROOTS, themeLayout } from "../theme/layout.js";
import type { Theme } from "../theme/theme.js";
import { attributesLayout, DECK, type DeckAttributes, readAttributes } from "./attributes.js";
import { OUTLINE, outlineLayout, type OutlineSection, type OutlineSlide, outlineTree, readOutline } from "./outline.js";

/** What the slides of a deck share, as it reads, with the hashes that an edit names. */
export interface DeckReading {
  attributes: DeckAttributes;
  theme: Theme;
  /** The layouts of its own. A deck that has none offers the starters. */
  layouts: Layouts;
  outline: (OutlineSlide | OutlineSection)[];
  /** The hash of each slide and section as the deck has it, and of each style, by root and id. */
  hashes: { outline: Record<string, string>; styles: Record<string, string> };
}

const deckIn = (entries: Entries): DeckReading => {
  const [styles, outline] = [stylesTree(entries), outlineTree(entries)];
  return {
    attributes: readAttributes(entries),
    theme: readTheme(entries, styles),
    layouts: readLayouts(entries),
    outline: readOutline(outline),
    hashes: { outline: hashesIn(outline), styles: hashesIn(styles) },
  };
};

const ROOTS = [DECK, OUTLINE, LAYOUTS, ...THEME_ROOTS];

/** What the document says that the slides of a deck share. */
export const readDeck = (yjs: Y.Doc): DeckReading => deckIn(entriesIn(yjs, ROOTS));

/** Undoes what the viewer of a copy writes to what the slides share, an edit at a time, and leaves what others wrote since. */
export const undoDeck = (yjs: Y.Doc): Undo => undoIn(yjs, ROOTS);

/** The documents of what decks share, each of at most `maxSlides` slides and sections, and `maxStyles` styles. */
export const createDeckDocument = ({ maxSlides, maxStyles }: { maxSlides: number; maxStyles: number }): LiveThings => {
  const { values, things } = themeLayout(maxStyles);
  return liveThings(
    {
      values: new Map([...attributesLayout, ...values, ...layoutsLayout]),
      things: new Map([...outlineLayout(maxSlides), ...things]),
    },
    { read: deckIn, plan: (asked) => ({ ops: opsFrom(asked), answer: deckIn }) },
  );
};
