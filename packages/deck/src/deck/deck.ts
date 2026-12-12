import type * as Y from "yjs";
import { entriesIn, type Entries } from "../entries/entries.js";
import { type DeckDocument, liveDocument } from "../live/model.js";
import { readTheme, stylesTree, THEME_ROOTS, themeLayout } from "../theme/layout.js";
import type { Theme } from "../theme/theme.js";
import { hashesIn } from "../things/hash.js";
import { attributesLayout, DECK, type DeckAttributes, readAttributes } from "./attributes.js";
import { OUTLINE, outlineLayout, type OutlineSection, type OutlineSlide, outlineTree, readOutline } from "./outline.js";

/** What the slides of a deck share, as it reads, with the hashes that an edit names. */
export interface DeckReading {
  attributes: DeckAttributes;
  theme: Theme;
  outline: (OutlineSlide | OutlineSection)[];
  /** The hash of each slide and section as the deck has it, and of each style, by root and id. */
  hashes: { outline: Record<string, string>; styles: Record<string, string> };
}

const deckIn = (entries: Entries): DeckReading => {
  const [styles, outline] = [stylesTree(entries), outlineTree(entries)];
  return {
    attributes: readAttributes(entries),
    theme: readTheme(entries, styles),
    outline: readOutline(outline),
    hashes: { outline: hashesIn(outline), styles: hashesIn(styles) },
  };
};

/** What the document says that the slides of a deck share. */
export const readDeck = (yjs: Y.Doc): DeckReading => deckIn(entriesIn(yjs, [DECK, OUTLINE, ...THEME_ROOTS]));

/** The documents of what decks share, each of at most `maxSlides` slides and sections, and `maxStyles` styles. */
export const createDeckDocument = ({ maxSlides, maxStyles }: { maxSlides: number; maxStyles: number }): DeckDocument => {
  const { values, things } = themeLayout(maxStyles);
  return liveDocument(
    {
      values: new Map([...attributesLayout, ...values]),
      things: new Map([...outlineLayout(maxSlides), ...things]),
    },
    deckIn,
  );
};
