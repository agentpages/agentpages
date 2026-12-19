import type { State } from "@agentpages/client";
import { dataIn, type DeckReading, type ElementData, type HeldWords, idsEver, readDeck, readSlide, readWords, type Slide, type SlideReading } from "@agentpages/deck";
import { type Change, DATA, DECK, type Document, fromBase64, MAIN, SLIDES, WORDS } from "@agentpages/protocol";
import * as Y from "yjs";
import { SaidWords } from "../words/said.js";
import { Readings, type ReadingsPorts } from "./readings.js";

/** A slide that nobody wrote yet. */
const { slide: UNWRITTEN } = readSlide(new Y.Doc());

/** One document of a deck. */
export type DeckPart = Pick<Document, "collection" | "id">;

interface CopyPorts {
  state: State;
  /** Called with what a person changes in a live document here. */
  written: (part: DeckPart, update: Uint8Array) => void;
}

/** What a view has of the live documents of a deck, by their collections. */
interface LiveParts {
  deck: Readings<DeckReading>;
  slides: Readings<SlideReading>;
  words: Readings<ReturnType<typeof readWords>>;
}

const readingsOf = ({ written }: CopyPorts): LiveParts => {
  const portsOf = <T extends object>(collection: string, read: ReadingsPorts<T>["read"]): ReadingsPorts<T> => ({ read, written: (id, update) => { written({ collection, id }, update); } });
  return { deck: new Readings(portsOf(DECK, readDeck)), slides: new Readings(portsOf(SLIDES, readSlide)), words: new Readings(portsOf(WORDS, readWords)) };
};

/** A collection whose documents are live. */
type LiveName = keyof LiveParts;

/** One live document of a deck. */
export interface LivePart {
  collection: LiveName;
  id: string;
}

const LIVE: readonly string[] = [DECK, SLIDES, WORDS] satisfies LiveName[];

const isLive = (collection: string): collection is LiveName => LIVE.includes(collection);

/** What a view has of the documents of a deck. */
export class Copy {
  readonly #ports: CopyPorts;
  readonly #live: LiveParts;
  readonly #data = new Map<string, ElementData>();
  readonly #words: SaidWords;
  #isListed = false;

  constructor(ports: CopyPorts) {
    this.#ports = ports;
    this.#live = readingsOf(ports);
    this.#words = new SaidWords({ words: this.#live.words, data: this.#data });
  }

  /** Whether the documents are known, and every live one was read. */
  get isRead(): boolean {
    return this.#isListed && this.#live.deck.isRead && this.#live.slides.isRead && this.#live.words.isRead;
  }

  deck(id: string): DeckReading | undefined {
    return this.#live.deck.get(id);
  }

  /** A slide, empty while nobody wrote it. */
  slide(id: string): Slide {
    return this.#live.slides.get(id)?.slide ?? UNWRITTEN;
  }

  /** What the elements of a slide hold, and its notes. */
  words(id: string): HeldWords {
    return this.#words.on(id, this.slide(id));
  }

  /** Takes what an element holds that is no text. */
  hold(id: string, data: Record<string, unknown>): void {
    for (const [, now] of dataIn(new Map([[id, data]]))) this.#data.set(id, now);
  }

  /** Every id that something in the deck has or had. */
  get ids(): ReadonlySet<string> {
    return idsEver({ deck: this.#live.deck.held(MAIN)?.yjs ?? new Y.Doc(), slides: this.#live.slides.copies });
  }

  /** A live document to write in. One that nobody wrote yet begins here. */
  yjs({ collection, id }: LivePart): Y.Doc {
    const readings = this.#live[collection];
    const held = readings.held(id);
    if (held !== undefined) return held.yjs;
    const begun = readings.made(id);
    begun.isRead = true;
    return begun.yjs;
  }

  /** Takes every document there is. Resolves with whether each could be read. */
  addAll(documents: readonly Document[]): Promise<boolean>[] {
    this.#isListed = true;
    return documents.map((document) => this.add(document));
  }

  /** Takes a document as it is. Resolves with whether it could be read. */
  add({ collection, id, revision, data, state }: Document): Promise<boolean> {
    if (isLive(collection)) {
      if (state === undefined) return this.open({ collection, id }, revision);
      this.#live[collection].made(id).take(fromBase64(state));
    } else this.hold(id, data);
    return Promise.resolve(true);
  }

  /** Reads a live document as a revision left it, or as it is now. Resolves with whether it could. */
  open(part: LivePart, revision?: number): Promise<boolean> {
    return this.#live[part.collection].made(part.id).open(this.#ports.state.live(part), revision);
  }

  /** Takes a change of a document. Resolves with whether the document could be read, if this is the first of it. Only a live one has an update, and the first one is all of it (LIVE-7). */
  change({ collection, id, revision, document, update }: Change): Promise<boolean> {
    const held = isLive(collection) ? this.#live[collection].held(id) : undefined;
    if (update !== undefined && held !== undefined) held.merge(update);
    else if (document !== null) return this.add({ ...document, ...(update !== undefined && revision === 1 && { state: update }) });
    else if (collection === DATA) this.#data.delete(id);
    return Promise.resolve(true);
  }
}
