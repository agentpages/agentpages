import type { State } from "@agentpages/client";
import { type DeckReading, type HeldWords, idsEver, readDeck, readSlide, type Slide, type SlideReading, type StoredWords, WORDS } from "@agentpages/deck";
import { type Change, DECK, type Document, MAIN } from "@agentpages/protocol";
import * as Y from "yjs";
import { KeptWords } from "../words/kept.js";
import { LiveReading } from "./reading.js";

/** One document of a deck. */
export type DeckPart = Pick<Document, "collection" | "id">;

type Held = LiveReading<DeckReading> | LiveReading<SlideReading>;

interface CopyPorts {
  state: State;
  /** Called with what a person changes in a live document here. */
  written: (part: DeckPart, update: Uint8Array) => void;
}

/** What a view has of the documents of a deck. */
export class Copy {
  readonly #words = new KeptWords();
  readonly #ports: CopyPorts;
  readonly #decks = new Map<string, LiveReading<DeckReading>>();
  readonly #slides = new Map<string, LiveReading<SlideReading>>();
  #isListed = false;

  constructor(ports: CopyPorts) {
    this.#ports = ports;
  }

  /** Whether the documents are known, and every live one was read. */
  get isRead(): boolean {
    return this.#isListed && [...this.#decks.values(), ...this.#slides.values()].every(({ isRead }) => isRead);
  }

  deck(id: string): DeckReading | undefined {
    return this.#decks.get(id)?.says;
  }

  slide(id: string): Slide | undefined {
    return this.#slides.get(id)?.says.slide;
  }

  /** What the elements of a slide hold, and its notes. Undefined of a slide that nobody wrote yet. */
  words(id: string): HeldWords | undefined {
    const slide = this.slide(id);
    return slide && this.#words.on(id, slide);
  }

  hold(id: string, words: StoredWords): void {
    this.#words.add(id, words);
  }

  /** Every id that something in the deck has or had. */
  get ids(): ReadonlySet<string> {
    return idsEver({ deck: this.#decks.get(MAIN)?.yjs ?? new Y.Doc(), slides: new Map([...this.#slides].map(([id, { yjs }]) => [id, yjs])) });
  }

  /** A live document to write in. One that nobody wrote yet begins here. */
  yjs(part: DeckPart): Y.Doc {
    const held = this.#held(part);
    if (held !== undefined) return held.yjs;
    const begun = this.#made(part);
    begun.isRead = true;
    return begun.yjs;
  }

  /** Takes every document there is. Resolves with whether each could be read. */
  addAll(documents: readonly Document[]): Promise<boolean>[] {
    this.#isListed = true;
    return documents.map((document) => this.add(document));
  }

  /** Takes a document as it is. Resolves with whether it could be read. */
  add(document: Document): Promise<boolean> {
    const { collection, id, revision, data } = document;
    if (collection !== WORDS) return (this.#held(document) ?? this.#made(document)).open(this.#ports.state.live({ collection, id }), revision);
    this.#words.take(id, data);
    return Promise.resolve(true);
  }

  /** Takes a change of a document. Resolves with whether the document could be read, if this is the first of it. Only a live one has an update (LIVE-7). */
  change(change: Change): Promise<boolean> {
    const { id, document, update } = change;
    const held = this.#held(change);
    if (update !== undefined && held !== undefined) held.merge(update);
    else if (document === null) this.#words.drop(id);
    else return this.add(document);
    return Promise.resolve(true);
  }

  #held({ collection, id }: DeckPart): Held | undefined {
    return (collection === DECK ? this.#decks : this.#slides).get(id);
  }

  #made({ collection, id }: DeckPart): Held {
    const written = (update: Uint8Array): void => {
      this.#ports.written({ collection, id }, update);
    };
    if (collection === DECK) {
      const deck = new LiveReading({ read: readDeck, written });
      this.#decks.set(id, deck);
      return deck;
    }
    const slide = new LiveReading({ read: readSlide, written });
    this.#slides.set(id, slide);
    return slide;
  }
}
