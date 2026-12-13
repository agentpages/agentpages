import { hashOf } from "@agentpages/things";
import type * as Y from "yjs";
import type { DeckReading } from "../deck/deck.js";
import type { OutlineSection, OutlineSlide } from "../deck/outline.js";
import type { Slide, SlideElement } from "../elements/elements.js";
import { readSlide } from "../slide/slide.js";
import { type HeldWords, type StoredWords, wordsOn } from "./words.js";

/** A slide as it reads, with what its elements hold. */
export interface OpenSlide {
  slide: Slide;
  words: HeldWords;
  /** The hash of the slide with all that is in it. */
  hash: string;
  /** The hash of each element with all that is in it, by its id. */
  hashes: ReadonlyMap<string, string>;
}

/** A deck as it is at one moment. */
export interface Snapshot {
  deck: DeckReading;
  /** Its slides in order, by their ids. */
  slides: ReadonlyMap<string, OpenSlide>;
}

/** Some elements and all that is in them. */
export const within = (elements: readonly SlideElement[]): SlideElement[] => elements.flatMap((one) => [one, ...within(one.children)]);

/** A slide with its words. The hashes of the model leave out what the model does not hold yet, and these add it. */
export const openSlide = (yjs: Y.Doc, { id, stored }: { id: string; stored: ReadonlyMap<string, StoredWords> }): OpenSlide => {
  const { slide, hash, hashes } = readSlide(yjs);
  const words = wordsOn(stored, { id, elements: slide.elements });
  const heldBy = (elements: readonly SlideElement[]): unknown[] => within(elements).map((one) => words.contents.get(one.id) ?? null);
  return {
    slide,
    words,
    hash: hashOf([hash, heldBy(slide.elements), words.notes]),
    hashes: new Map(within(slide.elements).map((one) => [one.id, hashOf([hashes[one.id], heldBy([one])])])),
  };
};

/** A slide of an outline, with the section it is in. */
export interface Listed extends OutlineSlide {
  section?: OutlineSection;
}

/** The slides of an outline in order. */
export const listedIn = ({ outline }: DeckReading): Listed[] =>
  outline.flatMap((one): Listed[] => (one.kind === "slide" ? [one] : one.slides.map((slide) => Object.assign({}, slide, { section: one }))));

/** An element, with the slide it is on. */
export interface ElementOn {
  slide: string;
  element: SlideElement;
}

/** Every element of a deck, by its id. */
export const elementsIn = ({ slides }: Snapshot): Map<string, ElementOn> =>
  new Map([...slides].flatMap(([slide, open]) => within(open.slide.elements).map((element): [string, ElementOn] => [element.id, { slide, element }])));
