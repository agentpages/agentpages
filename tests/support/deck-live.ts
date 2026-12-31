import { createDeckDocument, createSlideDocument, type DeckReading, readDeck, readSlide, type SlideReading } from "@agentpages/deck";
import type { LiveModel } from "@agentpages/protocol";
import { kept, MAX_UPDATE_BYTES } from "./prose-live.ts";
import { AGENT } from "./prose.ts";
import { agentDoes, insertAt, type Open, type Reads } from "./things-live.ts";

export const SLIDES: Reads<SlideReading> = { ...createSlideDocument({ maxElements: 40 }), read: readSlide };

export const DECKS: Reads<DeckReading> = { ...createDeckDocument({ maxSlides: 6, maxStyles: 4 }), read: readDeck };

/** What an agent asks of a model. */
export const asking = (edit: unknown): Parameters<LiveModel["edit"]>[1] => ({ edit, by: AGENT, maxUpdateBytes: MAX_UPDATE_BYTES });

/** A slide with some things on it. */
export const slideWith = (...things: object[]): Open<SlideReading> => {
  const slide = { ...kept(), of: SLIDES };
  agentDoes(slide, insertAt("elements", ...things));
  return slide;
};
