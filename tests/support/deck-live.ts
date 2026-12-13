import { createDeckDocument, createSlideDocument, type DeckReading, type LiveThings, readDeck, readSlide, type SlideElement, type SlideReading, type ThingOp } from "@agentpages/deck";
import type { LiveChange } from "@agentpages/protocol";
import { expect } from "vitest";
import * as Y from "yjs";
import { asking, docFrom, type Kept, kept, save, worked } from "./prose-live.ts";
import { seeded } from "./random.ts";

/** A kind of live document, with what reads one. */
export interface Reads<T> extends LiveThings {
  read: (yjs: Y.Doc) => T;
}

/** A live document with what makes sense of it. */
export interface Open<T> extends Kept {
  of: Reads<T>;
}

export const SLIDES: Reads<SlideReading> = { ...createSlideDocument({ maxElements: 40 }), read: readSlide };

export const DECKS: Reads<DeckReading> = { ...createDeckDocument({ maxSlides: 6, maxStyles: 4 }), read: readDeck };

/** What an agent does, saved. */
export const agentDoes = <T>(document: Open<T>, ...ops: unknown[]): LiveChange | null => {
  const { change } = worked(document.of.model.edit(document, asking(ops)));
  save(document, change);
  return change;
};

/** A thing to insert: its id, its kind, what it has, and what it holds. */
export const thing = (id: string, { kind = "text", set = {}, holds = [] }: { kind?: string; set?: Record<string, unknown>; holds?: object[] } = {}): object => ({ id, kind, set, holds });

export const insertAt = (root: string, ...things: object[]): object => ({ op: "insert", root, things, at: { side: "end" } });

/** A slide with some things on it. */
export const slideWith = (...things: object[]): Open<SlideReading> => {
  const slide = { ...kept(), of: SLIDES };
  agentDoes(slide, insertAt("elements", ...things));
  return slide;
};

/** A slide with `a`, the group `g` that holds `b` and `c`, and `d`. */
export const grouped = (): Open<SlideReading> => slideWith(thing("a"), thing("g", { kind: "group", holds: [thing("b"), thing("c")] }), thing("d"));

/** Makes a document what it was after so many of its changes, saved. */
export const restoring = <T>(document: Open<T>, count: number): LiveChange | null => {
  const change = document.of.model.restore(document, document.parts.slice(0, count));
  save(document, change);
  return change;
};

/** A person's copy of a document, as it is now. */
export const opened = <T>(document: Open<T>): Y.Doc => docFrom(document.of.model.state(document));

/** What a person does to a copy of their own, as one update. */
export const updateOf = (yjs: Y.Doc, act: (yjs: Y.Doc) => void): Uint8Array => {
  const known = Y.encodeStateVector(yjs);
  act(yjs);
  return Y.encodeStateAsUpdate(yjs, known);
};

/** What a person who sees a document as it is now does to it with ops, as an update. It is not merged. */
export const personDoes = <T>(document: Open<T>, ...ops: ThingOp[]): Uint8Array =>
  updateOf(opened(document), (yjs) => { worked(document.of.edit(yjs, { ops, random: seeded(yjs.clientID) })); });

/** What a person writes into a root by hand, as an update. It is not merged. */
export const personWrites = <T>(document: Open<T>, written: Record<string, Record<string, unknown>>): Uint8Array =>
  updateOf(opened(document), (yjs) => {
    Object.entries(written).forEach(([root, entries]) => { Object.entries(entries).forEach(([key, value]) => { yjs.getMap(root).set(key, value); }); });
  });

/** The same of what is on a slide. */
export const personPuts = <T>(slide: Open<T>, elements: Record<string, unknown>): Uint8Array => personWrites(slide, { elements });

/** Merges updates, saved, and returns what was mended. */
export const merging = <T>(document: Open<T>, ...updates: Uint8Array[]): (string[] | undefined)[] =>
  updates.map((update) => {
    const change = worked(document.of.model.merge(document, update));
    save(document, change);
    return change?.notices;
  });

export const readingOf = <T>(document: Open<T>): T => document.of.read(opened(document));

/** Elements and what they hold, such as `a g(b c) d`. */
export const shapeOf = (elements: readonly SlideElement[]): string => elements.map(({ id, children }) => (children.length === 0 ? id : `${id}(${shapeOf(children)})`)).join(" ");

export const shape = (slide: Open<SlideReading>): string => shapeOf(readingOf(slide).slide.elements);

/** Every entry of a root, as the document holds it. */
export const entriesOf = <T>(document: Open<T>, root: string): Record<string, unknown> => opened(document).getMap(root).toJSON();

/** The entries of a root that an update writes, also those that it writes as they were. */
export const writtenBy = <T>(document: Open<T>, { root, update }: { root: string; update: Uint8Array }): string[] => {
  const yjs = opened(document);
  const written: string[] = [];
  yjs.getMap(root).observe(({ keysChanged }) => { written.push(...[...keysChanged].map(String)); });
  Y.applyUpdate(yjs, update);
  return written;
};

/** A text that a pattern finds something in. */
export const saying = (pattern: RegExp): unknown => expect.stringMatching(pattern);

/** A refusal of what was asked for. */
export const invalid = (code: string, message: unknown): object => ({ error: "InvalidParams", code, message });
