import { createBoardDocument } from "@agentpages/board";
import { createDeckDocument, createDeckEditor, createSlideDocument, wordsModel } from "@agentpages/deck";
import { proseModel } from "@agentpages/prose";
import { BOARD, browserTimers, DECK, PROSE, SLIDE, WORDS } from "@agentpages/protocol";
import { ajvSchemaCompiler, type Ports } from "@agentpages/server";
import { IDS } from "./ids.js";

const DECKS = { deck: createDeckDocument({ maxSlides: 500, maxStyles: 200 }), slide: createSlideDocument({ maxElements: 500 }) };

/** What the Store of every server is made with, whatever its options. */
export const ADAPTERS: Pick<Ports, "compiler" | "decks" | "ids" | "models" | "timers"> = {
  compiler: ajvSchemaCompiler,
  ids: IDS,
  models: new Map([
    [PROSE, proseModel],
    [DECK, DECKS.deck.model],
    [SLIDE, DECKS.slide.model],
    [WORDS, wordsModel],
    [BOARD, createBoardDocument({ maxElements: 5000 }).model],
  ]),
  decks: createDeckEditor(DECKS),
  timers: browserTimers,
};
